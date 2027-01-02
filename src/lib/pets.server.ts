import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { makeSlug, parsePetSearch } from "./pet-rules";

export type PetRow = Database["public"]["Tables"]["pets"]["Row"] & {
  recovered_at?: string | null;
};
export type RecordRow = Database["public"]["Tables"]["health_records"]["Row"];

function db() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    // Opaque sb_ keys aren't JWTs; send only apikey, not the default Authorization bearer.
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`)
          h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

export async function fetchPets(q: string): Promise<PetRow[]> {
  let query = db().from("pets").select("*").order("created_at", { ascending: false }).limit(50);
  const search = parsePetSearch(q);
  if (search.kind === "microchip") query = query.like("microchip", `${search.value}%`);
  if (search.kind === "text")
    query = query.or(`qr_slug.eq.${search.value},name.ilike.%${search.value}%`);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

export async function fetchFeedPets(): Promise<PetRow[]> {
  const client = db();
  const { data, error } = await client
    .from("pets")
    .select("*")
    .or("is_lost.eq.true,recovered_at.not.is.null")
    .order("is_lost", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(100);

  if (!error) return (data ?? []) as PetRow[];

  // Fallback seguro antes de correr la migración de recovered_at en Supabase.
  const { data: fallbackData, error: fallbackError } = await client
    .from("pets")
    .select("*")
    .eq("is_lost", true)
    .order("created_at", { ascending: false })
    .limit(100);

  if (fallbackError) throw new Error(fallbackError.message);
  return (fallbackData ?? []) as PetRow[];
}

export async function fetchPetWithRecords(
  slug: string,
): Promise<{ pet: PetRow; records: RecordRow[] } | null> {
  const client = db();
  const { data: pet, error } = await client.from("pets").select("*").eq("qr_slug", slug).maybeSingle();
  if (error) throw new Error(error.message);
  if (!pet) return null;
  const { data: records, error: recordsError } = await client
    .from("health_records")
    .select("*")
    .eq("pet_id", pet.id)
    .order("administered_at", { ascending: false })
    .order("created_at", { ascending: false });
  if (recordsError) throw new Error(recordsError.message);
  return { pet: pet as PetRow, records };
}

export type NewPet = Pick<
  Database["public"]["Tables"]["pets"]["Row"],
  | "microchip"
  | "name"
  | "species"
  | "breed"
  | "sex"
  | "neutered"
  | "color"
  | "medical_alert"
  | "tutor_name"
  | "tutor_whatsapp"
>;

export async function insertPet(
  input: NewPet,
): Promise<{ ok: true; slug: string } | { ok: false; error: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  const suffix = Array.from(bytes, (b) => (b % 36).toString(36)).join("");
  const slug = makeSlug(input.name, suffix);
  const { error } = await db()
    .from("pets")
    .insert({ ...input, qr_slug: slug });
  if (error) {
    if (error.code === "23505")
      return { ok: false, error: "Ya hay una mascota registrada con ese microchip." };
    console.error(error);
    return { ok: false, error: "No se pudo guardar la mascota. Probá de nuevo." };
  }
  return { ok: true, slug };
}

export type RecordTypeDb = "vaccine" | "deworming" | "surgery" | "consultation" | "travel_cert";

export type NewRecord = {
  type: string;
  title: string;
  batch: string | null;
  applied_on: string;
  next_due: string | null;
  notes?: string | null;
  vet_name?: string;
  vet_license?: string;
  clinic_name?: string | null;
};

type HealthRecordPayload = {
  record_type: RecordTypeDb;
  title: string;
  product_batch: string | null;
  administered_at: string;
  next_due_date: string | null;
  notes: string | null;
  vet_name: string | null;
  clinic_name: string | null;
};

const RECORD_TYPE_MAP: Record<string, RecordTypeDb> = {
  vaccine: "vaccine",
  vacuna: "vaccine",
  vacunas: "vaccine",
  deworming: "deworming",
  desparasitacion: "deworming",
  desparasitación: "deworming",
  antiparasitario: "deworming",
  surgery: "surgery",
  cirugia: "surgery",
  cirugía: "surgery",
  consultation: "consultation",
  consulta: "consultation",
  control: "consultation",
  travel_cert: "travel_cert",
  certificado: "travel_cert",
  certificado_viaje: "travel_cert",
};

function mapRecordType(rawType: string): RecordTypeDb {
  const normalized = rawType.trim().toLowerCase();
  return RECORD_TYPE_MAP[normalized] ?? "consultation";
}

function buildRecordPayload(input: NewRecord): HealthRecordPayload {
  const cleanVetName = input.vet_name?.trim() || null;
  const cleanLicense = input.vet_license?.trim() || null;
  const vetDisplay =
    cleanVetName && cleanLicense
      ? `${cleanVetName} (MP ${cleanLicense})`
      : cleanVetName ?? (cleanLicense ? `MP ${cleanLicense}` : null);

  return {
    record_type: mapRecordType(input.type),
    title: input.title,
    product_batch: input.batch,
    administered_at: input.applied_on,
    next_due_date: input.next_due,
    notes: input.notes?.trim() ? input.notes.trim() : null,
    vet_name: vetDisplay,
    clinic_name: input.clinic_name?.trim() ? input.clinic_name.trim() : null,
  };
}

export async function insertRecord(
  slug: string,
  input: NewRecord,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = db();
  const { data: pet } = await client.from("pets").select("id").eq("qr_slug", slug).maybeSingle();
  if (!pet) return { ok: false, error: "No encontramos esa mascota." };

  const payload = {
    pet_id: pet.id,
    ...buildRecordPayload(input),
  };

  // Mantiene compatibilidad hasta regenerar src/integrations/supabase/types.ts desde Supabase.
  const { error } = await client.from("health_records").insert(payload as never);
  if (error) {
    console.error(error);
    return { ok: false, error: `Error: ${error.message} (${error.code})` };
  }
  return { ok: true };
}

export async function updateRecord(
  slug: string,
  recordId: string,
  input: NewRecord,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = db();
  const { data: pet } = await client.from("pets").select("id").eq("qr_slug", slug).maybeSingle();
  if (!pet) return { ok: false, error: "No encontramos esa mascota." };

  const payload = buildRecordPayload(input);
  const { data, error } = await client
    .from("health_records")
    .update(payload as never)
    .eq("id", recordId)
    .eq("pet_id", pet.id)
    .select("id");

  if (error) {
    console.error(error);
    return { ok: false, error: `Error: ${error.message} (${error.code})` };
  }
  if (!data || data.length === 0) {
    return { ok: false, error: "No encontramos ese registro para modificar." };
  }
  return { ok: true };
}

export async function deleteRecord(
  slug: string,
  recordId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = db();
  const { data: pet } = await client.from("pets").select("id").eq("qr_slug", slug).maybeSingle();
  if (!pet) return { ok: false, error: "No encontramos esa mascota." };

  const { data, error } = await client
    .from("health_records")
    .delete()
    .eq("id", recordId)
    .eq("pet_id", pet.id)
    .select("id");

  if (error) {
    console.error(error);
    return { ok: false, error: `Error: ${error.message} (${error.code})` };
  }
  if (!data || data.length === 0) {
    return { ok: false, error: "No encontramos ese registro para borrar." };
  }
  return { ok: true };
}

export async function updateLost(
  slug: string,
  isLost: boolean,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = db();
  const nextValues = isLost
    ? { is_lost: true, recovered_at: null }
    : { is_lost: false, recovered_at: new Date().toISOString() };

  const { data, error } = await client
    .from("pets")
    .update(nextValues as never)
    .eq("qr_slug", slug)
    .select("qr_slug");

  if (error && error.code === "42703") {
    // Fallback si la columna recovered_at todavía no existe en Supabase.
    const { data: fallbackData, error: fallbackError } = await client
      .from("pets")
      .update({ is_lost: isLost } as never)
      .eq("qr_slug", slug)
      .select("qr_slug");
    if (fallbackError) {
      console.error(fallbackError);
      return { ok: false, error: `Error: ${fallbackError.message} (${fallbackError.code})` };
    }
    if (!fallbackData || fallbackData.length === 0) {
      return { ok: false, error: "No se encontró la mascota para actualizar." };
    }
    return { ok: true };
  }

  if (error) {
    console.error(error);
    return { ok: false, error: `Error: ${error.message} (${error.code})` };
  }
  if (!data || data.length === 0) {
    return { ok: false, error: "No se encontró la mascota para actualizar." };
  }
  return { ok: true };
}

export async function updatePetPhoto(
  slug: string,
  photoUrl: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await db()
    .from("pets")
    .update({ photo_url: photoUrl } as never)
    .eq("qr_slug", slug)
    .select("qr_slug");
  if (error || !data || data.length === 0) {
    if (error) console.error(error);
    return { ok: false, error: "No se pudo actualizar la foto. Probá de nuevo." };
  }
  return { ok: true };
}
