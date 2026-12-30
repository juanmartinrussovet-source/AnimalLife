import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Copy, ExternalLink, Lock, Plus, TriangleAlert } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { BottomBar, Page, PanelHeader } from "@/components/brand";
import { FormField, formText } from "@/components/form-bits";
import { Fact, PetPhoto, PetQr, formatMicrochip, usePublicLink } from "@/components/pet-bits";
import { PetNotFound, RouteError } from "@/components/route-states";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { petQuery } from "@/lib/pet-queries";
import { RECORD_TYPES, formatDate, formatWhatsapp, neuteredLabel } from "@/lib/pet-rules";
import { addHealthRecord } from "@/lib/pets.functions";

const RECORD_TYPE_LABELS: Record<string, string> = {
  vaccine: "Vacuna",
  deworming: "Desparasitación",
  surgery: "Cirugía",
  consultation: "Consulta",
  travel_cert: "Certificado de viaje",
};

export const Route = createFileRoute("/vet/$slug")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(petQuery(params.slug)),
  head: ({ loaderData }) => {
    const title = loaderData
      ? `Ficha de ${loaderData.pet.name} | AnimalLife`
      : "Ficha | AnimalLife";
    return {
      meta: [
        { title },
        { name: "description", content: "Ficha veterinaria con historial sanitario y enlace QR." },
        { property: "og:title", content: title },
        {
          property: "og:description",
          content: "Ficha veterinaria con historial sanitario y enlace QR.",
        },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
        { name: "robots", content: "noindex" },
      ],
    };
  },
  component: PetFile,
  errorComponent: RouteError,
  notFoundComponent: PetNotFound,
});

function PetFile() {
  const { slug } = Route.useParams();
  const { data } = useSuspenseQuery(petQuery(slug));
  const { pet, records, today } = data;
  const link = usePublicLink(slug);
  const [adding, setAdding] = useState(false);

  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Enlace copiado");
    } catch {
      toast.error("No se pudo copiar. Mantené apretado el enlace para copiarlo.");
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <PanelHeader title="Ficha" back={{ to: "/vet", label: "Volver al buscador" }} />
      <Page withBar>
        {pet.is_lost ? (
          <p className="mb-3 rounded-xl bg-destructive px-4 py-2.5 text-center text-sm font-extrabold text-destructive-foreground">
            ⚠️ Reportada como PERDIDA por su tutor
          </p>
        ) : null}

        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
          <PetPhoto url={pet.photo_url} name={pet.name} priority className="size-24 rounded-2xl" />
          <div className="min-w-0">
            <h1 className="truncate text-3xl font-extrabold tracking-tight">{pet.name}</h1>
            <p className="text-sm text-muted-foreground">Microchip</p>
            <p className="font-mono text-sm font-bold break-all">
              {formatMicrochip(pet.microchip)}
            </p>
          </div>
        </div>

        {pet.medical_alert ? (
          <div className="mt-4 rounded-2xl border-2 border-warning-border bg-warning p-3 text-warning-foreground">
            <p className="flex items-center gap-2 text-xs font-extrabold tracking-wide uppercase">
              <TriangleAlert className="size-4 shrink-0" />
              Alerta médica crítica
            </p>
            <p className="mt-0.5 text-base font-extrabold">{pet.medical_alert}</p>
          </div>
        ) : null}

        <dl className="mt-4 grid grid-cols-2 gap-2">
          <Fact label="Especie" value={pet.species} />
          <Fact label="Raza" value={pet.breed} />
          <Fact label="Sexo" value={pet.sex} />
          <Fact label="Castración" value={neuteredLabel(pet.sex, pet.neutered)} />
          <Fact label="Color" value={pet.color} />
          <Fact label="Tutor" value={pet.tutor_name} />
          <div className="col-span-2">
            <Fact label="WhatsApp del tutor" value={formatWhatsapp(pet.tutor_whatsapp)} />
          </div>
        </dl>

        <section className="mt-6 rounded-2xl border p-4" aria-labelledby="qr-title">
          <h2 id="qr-title" className="text-sm font-extrabold tracking-wide uppercase">
            Enlace QR de la chapita
          </h2>
          <div className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
            <PetQr link={link} size={112} />
            <div className="min-w-0">
              <p className="text-xs break-all text-muted-foreground">{link ?? `/p/${slug}`}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={copyLink}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary-soft px-3 text-sm font-bold text-primary-deep"
                >
                  <Copy className="size-4" />
                  Copiar
                </button>
                <Link
                  to="/p/$slug"
                  params={{ slug }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-sm font-bold text-primary-deep"
                >
                  <ExternalLink className="size-4" />
                  Ver vista pública
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-6" aria-labelledby="records-title">
          <h2 id="records-title" className="text-sm font-extrabold tracking-wide uppercase">
            Registros sanitarios
          </h2>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Lock className="size-3.5 shrink-0" />
            Cada registro queda firmado y no se puede borrar.
          </p>

          {records.length === 0 ? (
            <p className="mt-3 rounded-2xl border border-dashed p-5 text-center text-sm text-muted-foreground">
              Todavía no hay registros. Cargá el primero con el botón de abajo.
            </p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              {records.map((r) => {
                const rec = r as typeof r & {
                  record_type?: string | null;
                  product_batch?: string | null;
                  administered_at?: string | null;
                  next_due_date?: string | null;
                  clinic_name?: string | null;
                };
                const rawType = rec.record_type ?? rec.type ?? "";
                const displayType = RECORD_TYPE_LABELS[rawType] ?? rawType;
                const appliedDate = rec.administered_at ?? rec.applied_on ?? "";
                const batchValue = rec.product_batch ?? rec.batch ?? null;
                const nextDueDate = rec.next_due_date ?? rec.next_due ?? null;

                return (
                  <li key={r.id} className="rounded-2xl border bg-card p-4">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                      <div className="min-w-0">
                        <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-extrabold text-primary-deep">
                          {displayType}
                        </span>
                        <p className="mt-1.5 text-base font-extrabold break-words">{r.title}</p>
                      </div>
                      <p className="shrink-0 text-sm font-bold">
                        {appliedDate ? formatDate(appliedDate) : "—"}
                      </p>
                    </div>
                    {batchValue ? (
                      <p className="mt-1 text-sm text-muted-foreground">Lote/Marca: {batchValue}</p>
                    ) : null}
                    {nextDueDate ? (
                      <p
                        className={`mt-1 text-sm font-bold ${nextDueDate < today ? "text-destructive" : "text-primary-deep"}`}
                      >
                        Próximo vencimiento: {formatDate(nextDueDate)}
                      </p>
                    ) : null}
                    {r.notes ? <p className="mt-1 text-sm break-words">{r.notes}</p> : null}
                    {r.vet_name || rec.clinic_name ? (
                      <p className="mt-2 border-t pt-2 text-xs text-muted-foreground">
                        Firmado por{" "}
                        <span className="font-bold text-foreground">
                          {r.vet_name ?? "Veterinario/a"}
                        </span>
                        {rec.clinic_name ? ` · ${rec.clinic_name}` : ""}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </Page>

      <BottomBar>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="btn-big bg-primary text-primary-foreground shadow-lg shadow-primary/30"
        >
          <Plus className="size-6 shrink-0" />
          Nuevo Registro Sanitario
        </button>
      </BottomBar>

      <NewRecordSheet
        slug={slug}
        petName={pet.name}
        today={today}
        open={adding}
        onOpenChange={setAdding}
      />
    </div>
  );
}

const SIGNATURE_KEY = "animallife.vet-signature";

function addOneYearIso(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return "";
  const year = Number(match[1]) + 1;
  const month = Number(match[2]);
  const day = Number(match[3]);
  // Evita fechas inválidas en años bisiestos (29/02 -> 28/02).
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const safeDay = Math.min(day, lastDayOfMonth);
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(safeDay).padStart(2, "0")}`;
}

function isVaccineType(type: string): boolean {
  return type.trim().toLowerCase().startsWith("vacun");
}

function NewRecordSheet({
  slug,
  petName,
  today,
  open,
  onOpenChange,
}: {
  slug: string;
  petName: string;
  today: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const add = useServerFn(addHealthRecord);
  const [vetName, setVetName] = useState("");
  const [vetLicense, setVetLicense] = useState("");

  const [recordType, setRecordType] = useState<string>(RECORD_TYPES[0] ?? "Vacuna");
  const [appliedOn, setAppliedOn] = useState(today);
  const [nextDue, setNextDue] = useState(() =>
    isVaccineType(RECORD_TYPES[0] ?? "Vacuna") ? addOneYearIso(today) : "",
  );
  const [nextDueTouched, setNextDueTouched] = useState(false);

  // Carga la firma guardada (nombre y matrícula) cada vez que se abre el formulario.
  useEffect(() => {
    if (!open) return;
    const defaultType = RECORD_TYPES[0] ?? "Vacuna";
    setRecordType(defaultType);
    setAppliedOn(today);
    setNextDueTouched(false);
    setNextDue(isVaccineType(defaultType) ? addOneYearIso(today) : "");

    try {
      const saved: unknown = JSON.parse(localStorage.getItem(SIGNATURE_KEY) ?? "null");
      if (saved && typeof saved === "object") {
        if ("name" in saved && saved.name) setVetName(String(saved.name));
        if ("license" in saved && saved.license) setVetLicense(String(saved.license));
      }
    } catch {
      // Nada guardado todavía o modo privado.
    }
  }, [open, today]);

  function handleTypeChange(nextType: string) {
    setRecordType(nextType);
    if (!nextDueTouched) {
      setNextDue(isVaccineType(nextType) ? addOneYearIso(appliedOn) : "");
    }
  }

  function handleAppliedOnChange(nextDate: string) {
    setAppliedOn(nextDate);
    if (isVaccineType(recordType) && !nextDueTouched) {
      setNextDue(addOneYearIso(nextDate));
    }
  }

  const mutation = useMutation({
    mutationFn: add,
    onSuccess: async (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const cleanName = vetName.trim();
      const cleanLicense = vetLicense.trim();
      try {
        localStorage.setItem(
          SIGNATURE_KEY,
          JSON.stringify({ name: cleanName, license: cleanLicense }),
        );
      } catch {
        // Modo privado: simplemente no se recuerda la firma.
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["pet", slug] }),
        queryClient.invalidateQueries({ queryKey: ["public-pet", slug] }),
      ]);
      toast.success("Registro guardado y firmado.");
      onOpenChange(false);
    },
    onError: () => toast.error("No se pudo guardar el registro. Probá de nuevo."),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    mutation.mutate({
      data: {
        slug,
        type: recordType,
        title: formText(form, "title"),
        batch: formText(form, "batch"),
        applied_on: appliedOn,
        next_due: nextDue || null,
        notes: formText(form, "notes"),
        vet_name: vetName.trim(),
        vet_license: vetLicense.trim(),
      },
    });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto rounded-t-3xl">
        <form onSubmit={submit} className="mx-auto flex max-w-md flex-col gap-4 pb-2">
          <SheetHeader className="text-left">
            <SheetTitle className="text-xl font-extrabold">Nuevo Registro Sanitario</SheetTitle>
            <SheetDescription>
              Para {petName}. Una vez guardado no se puede modificar ni borrar.
            </SheetDescription>
          </SheetHeader>

          <FormField label="Tipo">
            <select
              name="type"
              required
              value={recordType}
              onChange={(e) => handleTypeChange(e.target.value)}
              className="field"
            >
              {RECORD_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Título" hint="Ej: Antirrábica, Séxtuple, Control anual.">
            <input name="title" required maxLength={100} autoComplete="off" className="field" />
          </FormField>
          <FormField label="Lote/Marca">
            <input name="batch" maxLength={100} autoComplete="off" className="field" />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Fecha de aplicación">
              <input
                name="applied_on"
                type="date"
                required
                value={appliedOn}
                onChange={(e) => handleAppliedOnChange(e.target.value)}
                className="field"
              />
            </FormField>
            <FormField label="Próximo vencimiento">
              <input
                name="next_due"
                type="date"
                value={nextDue}
                onChange={(e) => {
                  setNextDueTouched(true);
                  setNextDue(e.target.value);
                }}
                className="field"
              />
            </FormField>
          </div>
          <FormField label="Notas">
            <textarea name="notes" maxLength={1000} rows={3} className="field h-auto py-2.5" />
          </FormField>

          <fieldset className="rounded-2xl bg-muted p-3">
            <legend className="px-1 text-xs font-extrabold tracking-wide uppercase">Firma</legend>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Veterinario/a">
                <input
                  value={vetName}
                  onChange={(e) => setVetName(e.target.value)}
                  required
                  maxLength={80}
                  autoComplete="name"
                  className="field"
                />
              </FormField>
              <FormField label="Matrícula">
                <input
                  value={vetLicense}
                  onChange={(e) => setVetLicense(e.target.value)}
                  required
                  maxLength={40}
                  autoComplete="on"
                  className="field"
                />
              </FormField>
            </div>
          </fieldset>

          <button
            type="submit"
            disabled={mutation.isPending}
            className="btn-big sticky bottom-0 bg-primary text-primary-foreground shadow-lg shadow-primary/30"
          >
            {mutation.isPending ? "Guardando…" : "Guardar y firmar"}
          </button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
