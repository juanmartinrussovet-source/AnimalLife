import { useRef } from "react";
import { createClient } from "@supabase/supabase-js";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  CalendarClock,
  Camera,
  ClipboardList,
  ExternalLink,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { AppNav } from "@/components/app-nav";
import { Page, PanelHeader } from "@/components/brand";
import { PetPhoto, PetQr, formatMicrochip, usePublicLink } from "@/components/pet-bits";
import { PetNotFound, RouteError } from "@/components/route-states";
import { petQuery, petsQuery } from "@/lib/pet-queries";
import {
  formatDate,
  neuteredLabel,
  rabiesLabel,
  rabiesStatus,
  upcomingDueDates,
} from "@/lib/pet-rules";
import { setLostMode, updatePetPhotoFn } from "@/lib/pets.functions";

const PET_PHOTOS_BUCKET = "pet-photos";
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

function getBrowserSupabase() {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key =
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ??
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined);
  if (!url || !key) return null;

  return createClient(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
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

function fileExtension(file: File): string {
  const byName = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (byName) return byName;
  const byType = file.type.split("/")[1]?.toLowerCase().replace(/[^a-z0-9]/g, "");
  return byType || "jpg";
}

const RECORD_TYPE_LABELS: Record<string, string> = {
  vaccine: "Vacuna",
  deworming: "Desparasitación",
  surgery: "Cirugía",
  consultation: "Consulta",
  travel_cert: "Certificado de viaje",
};

function recordTypeLabel(type: string): string {
  return RECORD_TYPE_LABELS[type] ?? type;
}

export const Route = createFileRoute("/tutor")({
  validateSearch: z.object({ mascota: z.string().optional() }),
  loaderDeps: ({ search }) => ({ mascota: search.mascota }),
  loader: async ({ context, deps }) => {
    const pets = await context.queryClient.ensureQueryData(petsQuery(""));
    const slug = deps.mascota ?? pets[0]?.qr_slug ?? null;
    if (slug) await context.queryClient.ensureQueryData(petQuery(slug));
    return { slug };
  },
  head: () => ({
    meta: [
      { title: "Panel del tutor | AnimalLife" },
      {
        name: "description",
        content: "Carnet digital de tu mascota, próximas vacunas y modo PERDIDO.",
      },
      { property: "og:title", content: "Panel del tutor | AnimalLife" },
      {
        property: "og:description",
        content: "Carnet digital de tu mascota, próximas vacunas y modo PERDIDO.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: TutorPanel,
  errorComponent: RouteError,
  notFoundComponent: PetNotFound,
});

function TutorPanel() {
  const { slug } = Route.useLoaderData();
  const { data: pets } = useSuspenseQuery(petsQuery(""));

  return (
    <div className="min-h-screen bg-background">
      <PanelHeader title="Tutor" back={{ to: "/", label: "Volver al inicio" }} />
      <Page>
        <div className="mb-4">
          <AppNav active="tutor" />
        </div>
        {pets.length > 1 ? (
          <nav className="mb-4 flex gap-2 overflow-x-auto pb-1" aria-label="Mis mascotas">
            {pets.map((p) => (
              <Link
                key={p.id}
                to="/tutor"
                search={{ mascota: p.qr_slug }}
                aria-current={p.qr_slug === slug ? "page" : undefined}
                className={`inline-flex h-11 shrink-0 items-center rounded-full border px-4 text-sm font-bold ${
                  p.qr_slug === slug
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-card text-foreground"
                }`}
              >
                {p.name}
              </Link>
            ))}
          </nav>
        ) : null}
        {slug ? (
          <PetCard slug={slug} />
        ) : (
          <p className="rounded-2xl border border-dashed p-6 text-center text-muted-foreground">
            Todavía no hay mascotas registradas. Pedile a tu veterinario que la dé de alta.
          </p>
        )}
      </Page>
    </div>
  );
}

function PetCard({ slug }: { slug: string }) {
  const { data } = useSuspenseQuery(petQuery(slug));
  const { pet, records, today } = data;
  const link = usePublicLink(slug);
  const queryClient = useQueryClient();
  const setLost = useServerFn(setLostMode);
  const savePhoto = useServerFn(updatePetPhotoFn);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const mutation = useMutation({
    mutationFn: (input: { slug: string; isLost: boolean }) => setLost({ data: input }),
    onSuccess: (result, variables) => {
      if (!result.ok) toast.error(result.error);
      else
        toast.success(
          variables.isLost
            ? `Modo PERDIDO activado. La chapita de ${pet.name} ya muestra la alerta.`
            : `Modo PERDIDO desactivado. ¡Qué bueno que ${pet.name} está en casa!`,
        );
    },
    onError: () => toast.error("No se pudo cambiar el estado. Probá de nuevo."),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["pet", slug] }),
        queryClient.invalidateQueries({ queryKey: ["public-pet", slug] }),
        queryClient.invalidateQueries({ queryKey: ["pets"] }),
      ]),
  });

  const photoMutation = useMutation({
    mutationFn: async (file: File) => {
      const client = getBrowserSupabase();
      if (!client) {
        throw new Error(
          "Falta configurar VITE_SUPABASE_URL o la clave pública de Supabase en el cliente.",
        );
      }
      const ext = fileExtension(file);
      const path = `${slug}/avatar-${Date.now()}.${ext}`;
      const { error: uploadError } = await client.storage
        .from(PET_PHOTOS_BUCKET)
        .upload(path, file, { contentType: file.type, upsert: true });
      if (uploadError) throw new Error(uploadError.message);

      const { data: publicData } = client.storage.from(PET_PHOTOS_BUCKET).getPublicUrl(path);
      const result = await savePhoto({ data: { slug, photoUrl: publicData.publicUrl } });
      if (!result.ok) throw new Error(result.error);
      return publicData.publicUrl;
    },
    onSuccess: () => {
      toast.success(`Foto de ${pet.name} actualizada.`);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "No se pudo subir la foto.");
    },
    onSettled: () => {
      if (fileInputRef.current) fileInputRef.current.value = "";
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["pet", slug] }),
        queryClient.invalidateQueries({ queryKey: ["public-pet", slug] }),
        queryClient.invalidateQueries({ queryKey: ["pets"] }),
      ]);
    },
  });

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Elegí un archivo de imagen (JPG, PNG o WebP).");
      event.target.value = "";
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      toast.error("La imagen no puede superar los 5 MB.");
      event.target.value = "";
      return;
    }
    photoMutation.mutate(file);
  }

  const lost = mutation.isPending ? mutation.variables.isLost : pet.is_lost;

  const normalizedRecords = records.map((r: any) => ({
    ...r,
    type:
      r.type === "Vacuna" || r.record_type === "vaccine" || r.record_type === "Vacuna"
        ? "Vacuna"
        : (r.type ?? r.record_type ?? ""),
    title: r.title ?? "",
    applied_on: r.applied_on ?? r.administered_at ?? "",
    next_due: r.next_due ?? r.next_due_date ?? null,
  }));

  const upcoming = upcomingDueDates(normalizedRecords, today);

  return (
    <>
      <section
        aria-label={`Carnet digital de ${pet.name}`}
        className="overflow-hidden rounded-3xl bg-linear-to-br from-primary to-primary-deep text-primary-foreground shadow-xl shadow-primary/25"
      >
        <div className="flex items-center justify-between gap-2 px-5 pt-4 text-xs font-bold tracking-wide uppercase opacity-90">
          <span>Carnet digital</span>
          <span className="flex items-center gap-1">
            <ShieldCheck className="size-4" />
            AnimalLife
          </span>
        </div>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 px-5 pt-3">
          <div className="flex flex-col items-center gap-2">
            <PetPhoto
              url={pet.photo_url}
              name={pet.name}
              priority
              className="size-24 rounded-2xl border-2 border-primary-foreground/40"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              aria-label={`Cambiar foto de ${pet.name}`}
              onChange={handleFileChange}
              className="sr-only"
            />
            <button
              type="button"
              disabled={photoMutation.isPending}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-background/20 px-3 text-xs font-bold text-primary-foreground transition hover:bg-background/30 disabled:opacity-60"
            >
              <Camera className="size-3.5" />
              {photoMutation.isPending ? "Subiendo..." : "Cambiar foto"}
            </button>
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-3xl font-extrabold tracking-tight">{pet.name}</h1>
            <p className="text-sm font-medium opacity-90">
              {pet.species} · {pet.breed || "Sin raza"}
            </p>
            <p className="text-sm font-medium opacity-90">
              {pet.sex} · {neuteredLabel(pet.sex, pet.neutered)} · {pet.color}
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 bg-background/10 px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold tracking-wide uppercase opacity-80">Microchip</p>
            <p className="font-mono text-base font-bold">{formatMicrochip(pet.microchip)}</p>
            <p className="mt-2 text-[11px] font-bold tracking-wide uppercase opacity-80">
              Vacuna antirrábica
            </p>
            <p className="text-sm font-bold">{rabiesLabel(rabiesStatus(normalizedRecords, today))}</p>
          </div>
          <PetQr link={link} size={80} />
        </div>
      </section>

      {pet.medical_alert ? (
        <div className="mt-4 rounded-2xl border-2 border-warning-border bg-warning p-3 text-warning-foreground">
          <p className="flex items-center gap-2 text-xs font-extrabold tracking-wide uppercase">
            <TriangleAlert className="size-4 shrink-0" />
            Alerta médica crítica
          </p>
          <p className="mt-0.5 text-base font-extrabold">{pet.medical_alert}</p>
        </div>
      ) : null}

      <button
        type="button"
        role="switch"
        aria-checked={lost}
        aria-label="Modo PERDIDO"
        disabled={mutation.isPending}
        onClick={() => mutation.mutate({ slug, isLost: !lost })}
        className={`mt-4 grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-3xl border-2 p-5 text-left transition active:scale-[0.99] ${
          lost
            ? "border-destructive bg-destructive text-destructive-foreground"
            : "border-border bg-card text-foreground"
        }`}
      >
        <span className="min-w-0">
          <span className="block text-xl font-extrabold">
            {lost ? "⚠️ Modo PERDIDO activado" : "Modo PERDIDO"}
          </span>
          <span className={`mt-1 block text-sm ${lost ? "opacity-95" : "text-muted-foreground"}`}>
            {lost
              ? `La chapita de ${pet.name} muestra la alerta roja. Tocá para desactivarla.`
              : `Si ${pet.name} se pierde, activalo: su chapita mostrará la alerta roja al instante.`}
          </span>
        </span>
        <span
          aria-hidden="true"
          className={`flex h-10 w-18 shrink-0 items-center rounded-full p-1 transition-colors ${
            lost ? "bg-background/30" : "bg-input"
          }`}
        >
          <span
            className={`size-8 rounded-full bg-background shadow-md transition-transform ${
              lost ? "translate-x-8" : "translate-x-0"
            }`}
          />
        </span>
      </button>

      <Link
        to="/p/$slug"
        params={{ slug }}
        className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border text-sm font-bold text-primary-deep"
      >
        <ExternalLink className="size-4" />
        Ver cómo se ve la chapita al escanearla
      </Link>

      <section className="mt-6" aria-labelledby="upcoming-title">
        <h2
          id="upcoming-title"
          className="flex items-center gap-2 text-sm font-extrabold tracking-wide uppercase"
        >
          <CalendarClock className="size-4" />
          Próximas vacunas y vencimientos
        </h2>
        {upcoming.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed p-5 text-center text-sm text-muted-foreground">
            No hay vencimientos cargados.
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {upcoming.map(({ record, due, overdue }) => (
              <li
                key={record.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-card p-4"
              >
                <div className="min-w-0">
                  <p className="truncate text-base font-extrabold">{record.title}</p>
                  <p className="text-sm text-muted-foreground">{recordTypeLabel(record.record_type)}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p
                    className={`text-base font-extrabold ${overdue ? "text-destructive" : "text-primary-deep"}`}
                  >
                    {formatDate(due)}
                  </p>
                  <p
                    className={`text-xs font-bold ${overdue ? "text-destructive" : "text-muted-foreground"}`}
                  >
                    {overdue ? "Vencida" : "Vence"}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6" aria-labelledby="history-title">
        <h2
          id="history-title"
          className="flex items-center gap-2 text-sm font-extrabold tracking-wide uppercase"
        >
          <ClipboardList className="size-4" />
          Historial de vacunas y registros
        </h2>
        {records.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed p-5 text-center text-sm text-muted-foreground">
            Todavía no hay registros sanitarios cargados.
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {records.map((rec) => {
              const isOverdue = Boolean(rec.next_due_date && rec.next_due_date < today);
              return (
                <li key={rec.id} className="rounded-2xl border bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-base font-extrabold">{rec.title}</p>
                      <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                        {recordTypeLabel(rec.record_type)} · Aplicada {formatDate(rec.administered_at)}
                      </p>
                    </div>
                    {rec.next_due_date ? (
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                          isOverdue
                            ? "bg-destructive/15 text-destructive"
                            : "bg-primary/15 text-primary-deep"
                        }`}
                      >
                        {isOverdue ? "Vencida" : `Vence ${formatDate(rec.next_due_date)}`}
                      </span>
                    ) : null}
                  </div>
                  {rec.product_batch || rec.vet_name || rec.clinic_name ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {[
                        rec.product_batch ? `Lote ${rec.product_batch}` : null,
                        rec.vet_name,
                        rec.clinic_name,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  ) : null}
                  {rec.notes ? <p className="mt-1.5 text-sm">{rec.notes}</p> : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
