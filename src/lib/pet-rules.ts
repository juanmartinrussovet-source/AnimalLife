// Client-safe rules for AnimalLife: validation, links and what the public page may show.

export const SPECIES = ["Perro", "Gato"] as const;
export const SEXES = ["Macho", "Hembra"] as const;
export const RECORD_TYPES = [
  "Vacuna",
  "Desparasitación",
  "Cirugía",
  "Consulta",
  "Certificado",
] as const;

export function isValidMicrochip(value: string): boolean {
  return /^\d{15}$/.test(value);
}

/** Argentine mobile number as wa.me expects it (549 + 10 digits), or null when it can't be one. */
export function normalizeWhatsapp(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("54")) {
    digits = digits.slice(2);
    if (digits.startsWith("9")) digits = digits.slice(1);
  }
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits.length === 10 ? `549${digits}` : null;
}

export function formatWhatsapp(number: string): string {
  const m = /^549(\d{2})(\d{4})(\d{4})$/.exec(number);
  return m ? `+54 9 ${m[1]} ${m[2]}-${m[3]}` : `+${number}`;
}

export type Coords = { latitude: number; longitude: number };

export function finderMessage(petName: string, coords?: Coords): string {
  const intro = `Hola, encontré a ${petName}. Escaneé su chapita AnimalLife.`;
  if (!coords) return `${intro} ¿Cómo coordinamos para que vuelva a casa?`;
  return `${intro} Mi ubicación actual: https://www.google.com/maps?q=${coords.latitude},${coords.longitude}`;
}

export function whatsappLink(number: string, message: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

/** "2026-03-10" -> "10/03/2026", without going through a Date (no timezone shifts). */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

export function todayInArgentina(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(
    now,
  );
}

export type RecordLike = {
  type: string;
  title: string;
  applied_on: string;
  next_due: string | null;
};

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

export type RabiesStatus =
  | { state: "sin_registro" }
  | { state: "vigente"; until: string }
  | { state: "vencida"; until: string }
  | { state: "aplicada"; on: string };

/** The newest rabies vaccine decides: valid through its due date, expired the day after. */
export function rabiesStatus(records: RecordLike[], today: string): RabiesStatus {
  const latest = records
    .filter((r) => r.type === "Vacuna" && plain(r.title).includes("rabi"))
    .sort((a, b) => b.applied_on.localeCompare(a.applied_on))[0];
  if (!latest) return { state: "sin_registro" };
  if (!latest.next_due) return { state: "aplicada", on: latest.applied_on };
  return latest.next_due >= today
    ? { state: "vigente", until: latest.next_due }
    : { state: "vencida", until: latest.next_due };
}

export function rabiesLabel(status: RabiesStatus): string {
  switch (status.state) {
    case "vigente":
      return `Vigente hasta ${formatDate(status.until)}`;
    case "vencida":
      return `Vencida el ${formatDate(status.until)}`;
    case "aplicada":
      return `Aplicada el ${formatDate(status.on)}`;
    case "sin_registro":
      return "Sin registro";
  }
}

export type Upcoming<T extends RecordLike> = { record: T; due: string; overdue: boolean };

/** Next due dates, soonest first. A newer record with the same type and title replaces the older one. */
export function upcomingDueDates<T extends RecordLike>(records: T[], today: string): Upcoming<T>[] {
  const newest = new Map<string, T>();
  for (const r of records) {
    const key = `${r.type}|${plain(r.title)}`;
    const current = newest.get(key);
    if (!current || r.applied_on > current.applied_on) newest.set(key, r);
  }
  const out: Upcoming<T>[] = [];
  for (const record of newest.values()) {
    if (record.next_due)
      out.push({ record, due: record.next_due, overdue: record.next_due < today });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}

export type PetSearch =
  { kind: "none" } | { kind: "microchip"; value: string } | { kind: "text"; value: string };

/** Vet search box: microchip digits, a scanned QR link (…/p/slug), a QR code or a name. */
export function parsePetSearch(query: string): PetSearch {
  const q = query.trim();
  if (!q) return { kind: "none" };
  const fromLink = /\/p\/([a-z0-9-]+)/i.exec(q);
  if (fromLink?.[1]) return { kind: "text", value: fromLink[1].toLowerCase() };
  const compact = q.replace(/[\s.-]/g, "");
  if (/^\d+$/.test(compact)) return { kind: "microchip", value: compact.slice(0, 15) };
  const value = q
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  return value ? { kind: "text", value } : { kind: "none" };
}

export function makeSlug(name: string, suffix: string): string {
  const base =
    plain(name)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 24) || "mascota";
  return `${base}-${suffix}`;
}

export type PetLike = {
  slug: string;
  name: string;
  species: string;
  breed: string;
  sex: string;
  neutered: boolean;
  color: string;
  medical_alert: string | null;
  photo_url: string | null;
  tutor_whatsapp: string;
  is_lost: boolean;
};

/** Everything a stranger scanning the tag may see. Lists fields one by one so nothing else leaks. */
export function toPublicPet(pet: PetLike, records: RecordLike[], today: string) {
  return {
    slug: pet.slug,
    name: pet.name,
    species: pet.species,
    breed: pet.breed,
    sex: pet.sex,
    neutered: pet.neutered,
    color: pet.color,
    medicalAlert: pet.medical_alert,
    photoUrl: pet.photo_url,
    isLost: pet.is_lost,
    rabies: rabiesStatus(records, today),
    tutorWhatsapp: pet.tutor_whatsapp,
  };
}
export type PublicPet = ReturnType<typeof toPublicPet>;

export function neuteredLabel(sex: string, neutered: boolean): string {
  const word = sex === "Hembra" ? "Castrada" : "Castrado";
  return neutered ? word : `No ${word.toLowerCase()}`;
}
