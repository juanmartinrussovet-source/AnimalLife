import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Copy,
  ExternalLink,
  FileText,
  Lock,
  Pencil,
  Plus,
  Printer,
  Trash2,
  TriangleAlert,
  Unlock,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { BottomBar, Page, PanelHeader } from "@/components/brand";
import { FormField } from "@/components/form-bits";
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
import {
  addHealthRecord,
  deleteHealthRecord,
  updateHealthRecord,
} from "@/lib/pets.functions";

const RECORD_TYPE_LABELS: Record<string, string> = {
  vaccine: "Vacuna",
  deworming: "Desparasitación",
  surgery: "Cirugía",
  consultation: "Consulta",
  travel_cert: "Certificado de viaje",
};

type FilterTab = "all" | "vaccine" | "deworming" | "consultation" | "surgery" | "travel_cert";

const FILTER_TABS: { key: FilterTab; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "vaccine", label: "Vacunas" },
  { key: "deworming", label: "Desparasit." },
  { key: "consultation", label: "Consultas" },
  { key: "surgery", label: "Cirugías" },
  { key: "travel_cert", label: "Certificados" },
];

type RecordCategory = Exclude<FilterTab, "all">;

function normalizeCategory(rawType: string): RecordCategory {
  const n = rawType.trim().toLowerCase();
  if (n.startsWith("vacun") || n === "vaccine") return "vaccine";
  if (n.startsWith("despar") || n.startsWith("antipar") || n === "deworming") return "deworming";
  if (n.startsWith("cirug") || n === "surgery") return "surgery";
  if (n.startsWith("cert") || n === "travel_cert") return "travel_cert";
  return "consultation";
}

function getDateLabels(rawType: string): {
  dateLabel: string;
  nextLabel: string;
  nextCardLabel: string;
  batchLabel: string;
} {
  const cat = normalizeCategory(rawType);
  if (cat === "consultation") {
    return {
      dateLabel: "Fecha de la consulta",
      nextLabel: "Próxima consulta (opcional)",
      nextCardLabel: "Próxima consulta",
      batchLabel: "Fármaco / Indicaciones (opcional)",
    };
  }
  if (cat === "surgery") {
    return {
      dateLabel: "Fecha de la cirugía",
      nextLabel: "Control / Próxima cita (opcional)",
      nextCardLabel: "Próximo control",
      batchLabel: "Protocolo / Lote (opcional)",
    };
  }
  if (cat === "travel_cert") {
    return {
      dateLabel: "Fecha de emisión",
      nextLabel: "Vencimiento (opcional)",
      nextCardLabel: "Vencimiento",
      batchLabel: "N° de certificado (opcional)",
    };
  }
  return {
    dateLabel: "Fecha de aplicación",
    nextLabel: "Próximo vencimiento",
    nextCardLabel: "Próximo vencimiento",
    batchLabel: "Lote / Marca",
  };
}

type EditableRecord = {
  id: string;
  typeLabel: string;
  title: string;
  batch: string;
  applied_on: string;
  next_due: string;
  notes: string;
  vet_name: string;
  vet_license: string;
};

function parseVetSignature(raw: string | null | undefined): {
  name: string;
  license: string;
} {
  if (!raw) return { name: "", license: "" };
  const trimmed = raw.trim();
  const match = /^(.*?)\s*\(MP\s*([^)]+)\)\s*$/i.exec(trimmed);
  if (match) {
    return {
      name: match[1].trim(),
      license: match[2].trim(),
    };
  }
  return { name: trimmed, license: "" };
}

function resolveRecordTypeOption(rawType: string): string {
  const normalized = rawType.trim().toLowerCase();
  const exact = RECORD_TYPES.find((t) => t.toLowerCase() === normalized);
  if (exact) return exact;
  const label = RECORD_TYPE_LABELS[normalized];
  if (label) {
    const byLabel = RECORD_TYPES.find((t) => t.toLowerCase() === label.toLowerCase());
    if (byLabel) return byLabel;
  }
  return RECORD_TYPES[0] ?? "Vacuna";
}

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
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(petQuery(slug));
  const { pet, records, today } = data;
  const link = usePublicLink(slug);

  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [editMode, setEditMode] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [certOpen, setCertOpen] = useState(false);
  const [editing, setEditing] = useState<EditableRecord | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const remove = useServerFn(deleteHealthRecord);
  const deleteMutation = useMutation({
    mutationFn: remove,
    onSuccess: async (result) => {
      setDeletingId(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["pet", slug] }),
        queryClient.invalidateQueries({ queryKey: ["public-pet", slug] }),
      ]);
      toast.success("Registro eliminado.");
    },
    onError: () => {
      setDeletingId(null);
      toast.error("No se pudo borrar el registro. Probá de nuevo.");
    },
  });

  function openNew() {
    setEditing(null);
    setSheetOpen(true);
  }

  function openEdit(record: EditableRecord) {
    setEditing(record);
    setSheetOpen(true);
  }

  function confirmDelete(id: string, title: string) {
    const ok = window.confirm(`¿Seguro que querés borrar el registro "${title}"?`);
    if (!ok) return;
    setDeletingId(id);
    deleteMutation.mutate({ data: { slug, id } });
  }

  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Enlace copiado");
    } catch {
      toast.error("No se pudo copiar. Mantené apretado el enlace para copiarlo.");
    }
  }

  const counts: Record<FilterTab, number> = {
    all: records.length,
    vaccine: 0,
    deworming: 0,
    consultation: 0,
    surgery: 0,
    travel_cert: 0,
  };

  const normalizedRecords = records.map((r) => {
    const rec = r as typeof r & {
      record_type?: string | null;
      product_batch?: string | null;
      administered_at?: string | null;
      next_due_date?: string | null;
      clinic_name?: string | null;
    };
    const rawType = rec.record_type ?? rec.type ?? "";
    const category = normalizeCategory(rawType);
    counts[category] += 1;
    return {
      r,
      rec,
      rawType,
      category,
    };
  });

  const visibleRecords =
    activeTab === "all"
      ? normalizedRecords
      : normalizedRecords.filter((item) => item.category === activeTab);

  return (
    <div className="min-h-screen bg-background print:bg-white">
      <div className="print:hidden">
        <PanelHeader title="Ficha" back={{ to: "/vet", label: "Volver al buscador" }} />
      </div>

      <div className="print:hidden">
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
                  <button
                    type="button"
                    onClick={() => setCertOpen(true)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-primary/30 bg-card px-3 text-sm font-bold text-primary-deep"
                  >
                    <FileText className="size-4" />
                    Emitir certificado
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section className="mt-6" aria-labelledby="records-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="records-title" className="text-sm font-extrabold tracking-wide uppercase">
                Historial clínico
              </h2>
              {records.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setEditMode((prev) => !prev)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-extrabold transition-colors ${
                    editMode
                      ? "border-primary bg-primary-soft text-primary-deep"
                      : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  {editMode ? <Unlock className="size-3.5" /> : <Lock className="size-3.5" />}
                  {editMode ? "Salir de edición" : "Modo edición"}
                </button>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {editMode
                ? "Modo edición activo: podés editar o borrar registros."
                : "Vista de solo lectura. Activá «Modo edición» para modificar o borrar registros."}
            </p>

            {records.length > 0 ? (
              <div
                className="mt-3 flex gap-1.5 overflow-x-auto pb-1"
                role="tablist"
                aria-label="Filtrar historial por categoría"
              >
                {FILTER_TABS.map((tab) => {
                  const count = counts[tab.key];
                  const isActive = activeTab === tab.key;
                  if (tab.key !== "all" && count === 0) return null;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveTab(tab.key)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-extrabold transition-colors ${
                        isActive
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-muted-foreground"
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none ${
                          isActive
                            ? "bg-primary-foreground/20 text-primary-foreground"
                            : "bg-muted text-foreground"
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}

            {records.length === 0 ? (
              <p className="mt-3 rounded-2xl border border-dashed p-5 text-center text-sm text-muted-foreground">
                Todavía no hay registros. Cargá el primero con el botón de abajo.
              </p>
            ) : visibleRecords.length === 0 ? (
              <p className="mt-3 rounded-2xl border border-dashed p-5 text-center text-sm text-muted-foreground">
                No hay registros en esta categoría.
              </p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {visibleRecords.map(({ r, rec, rawType }) => {
                  const displayType = RECORD_TYPE_LABELS[rawType] ?? rawType;
                  const appliedDate = rec.administered_at ?? rec.applied_on ?? "";
                  const batchValue = rec.product_batch ?? rec.batch ?? null;
                  const nextDueDate = rec.next_due_date ?? rec.next_due ?? null;
                  const parsedVet = parseVetSignature(r.vet_name);
                  const isDeleting = deletingId === r.id && deleteMutation.isPending;
                  const labels = getDateLabels(rawType);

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
                        <p className="mt-1 text-sm text-muted-foreground">
                          {labels.batchLabel.replace(" (opcional)", "")}: {batchValue}
                        </p>
                      ) : null}
                      {nextDueDate ? (
                        <p
                          className={`mt-1 text-sm font-bold ${nextDueDate < today ? "text-destructive" : "text-primary-deep"}`}
                        >
                          {labels.nextCardLabel}: {formatDate(nextDueDate)}
                        </p>
                      ) : null}
                      {r.notes ? <p className="mt-1 text-sm break-words">{r.notes}</p> : null}

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
                        <p className="text-xs text-muted-foreground">
                          {r.vet_name || rec.clinic_name ? (
                            <>
                              Firmado por{" "}
                              <span className="font-bold text-foreground">
                                {r.vet_name ?? "Veterinario/a"}
                              </span>
                              {rec.clinic_name ? ` · ${rec.clinic_name}` : ""}
                            </>
                          ) : (
                            "Sin firma registrada"
                          )}
                        </p>
                        {editMode ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                openEdit({
                                  id: r.id,
                                  typeLabel: resolveRecordTypeOption(rawType),
                                  title: r.title ?? "",
                                  batch: batchValue ?? "",
                                  applied_on: appliedDate,
                                  next_due: nextDueDate ?? "",
                                  notes: r.notes ?? "",
                                  vet_name: parsedVet.name,
                                  vet_license: parsedVet.license,
                                })
                              }
                              disabled={isDeleting}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold text-primary-deep"
                            >
                              <Pencil className="size-3.5" />
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => confirmDelete(r.id, r.title ?? "este registro")}
                              disabled={isDeleting}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-destructive/30 px-2.5 text-xs font-bold text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                              {isDeleting ? "Borrando…" : "Borrar"}
                            </button>
                          </div>
                        ) : null}
                      </div>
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
            onClick={openNew}
            className="btn-big bg-primary text-primary-foreground shadow-lg shadow-primary/30"
          >
            <Plus className="size-6 shrink-0" />
            Nuevo Registro Sanitario
          </button>
        </BottomBar>

        <RecordSheet
          slug={slug}
          petName={pet.name}
          today={today}
          open={sheetOpen}
          editing={editing}
          onOpenChange={(nextOpen) => {
            setSheetOpen(nextOpen);
            if (!nextOpen) setEditing(null);
          }}
        />
      </div>

      <CertificateSheet
        open={certOpen}
        onOpenChange={setCertOpen}
        today={today}
        slug={slug}
        pet={pet}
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
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const safeDay = Math.min(day, lastDayOfMonth);
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(safeDay).padStart(2, "0")}`;
}

function isVaccineType(type: string): boolean {
  return type.trim().toLowerCase().startsWith("vacun");
}

function RecordSheet({
  slug,
  petName,
  today,
  open,
  editing,
  onOpenChange,
}: {
  slug: string;
  petName: string;
  today: string;
  open: boolean;
  editing: EditableRecord | null;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const add = useServerFn(addHealthRecord);
  const update = useServerFn(updateHealthRecord);

  const [recordType, setRecordType] = useState<string>(RECORD_TYPES[0] ?? "Vacuna");
  const [title, setTitle] = useState("");
  const [batch, setBatch] = useState("");
  const [appliedOn, setAppliedOn] = useState(today);
  const [nextDue, setNextDue] = useState("");
  const [nextDueTouched, setNextDueTouched] = useState(false);
  const [notes, setNotes] = useState("");
  const [vetName, setVetName] = useState("");
  const [vetLicense, setVetLicense] = useState("");

  const labels = getDateLabels(recordType);

  useEffect(() => {
    if (!open) return;

    let savedName = "";
    let savedLicense = "";
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(SIGNATURE_KEY) ?? "null");
      if (saved && typeof saved === "object") {
        if ("name" in saved && saved.name) savedName = String(saved.name);
        if ("license" in saved && saved.license) savedLicense = String(saved.license);
      }
    } catch {
      // Nada guardado todavía o modo privado.
    }

    if (editing) {
      setRecordType(editing.typeLabel);
      setTitle(editing.title);
      setBatch(editing.batch);
      setAppliedOn(editing.applied_on || today);
      setNextDue(editing.next_due);
      setNextDueTouched(true);
      setNotes(editing.notes);
      setVetName(editing.vet_name || savedName);
      setVetLicense(editing.vet_license || savedLicense);
      return;
    }

    const defaultType = RECORD_TYPES[0] ?? "Vacuna";
    setRecordType(defaultType);
    setTitle("");
    setBatch("");
    setAppliedOn(today);
    setNextDueTouched(false);
    setNextDue(isVaccineType(defaultType) ? addOneYearIso(today) : "");
    setNotes("");
    setVetName(savedName);
    setVetLicense(savedLicense);
  }, [open, editing, today]);

  function handleTypeChange(nextType: string) {
    setRecordType(nextType);
    if (!editing && !nextDueTouched) {
      setNextDue(isVaccineType(nextType) ? addOneYearIso(appliedOn) : "");
    }
  }

  function handleAppliedOnChange(nextDate: string) {
    setAppliedOn(nextDate);
    if (!editing && isVaccineType(recordType) && !nextDueTouched) {
      setNextDue(addOneYearIso(nextDate));
    }
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        slug,
        type: recordType,
        title: title.trim(),
        batch: batch.trim(),
        applied_on: appliedOn,
        next_due: nextDue || null,
        notes: notes.trim(),
        vet_name: vetName.trim(),
        vet_license: vetLicense.trim(),
      };
      if (editing) {
        return update({ data: { ...payload, id: editing.id } });
      }
      return add({ data: payload });
    },
    onSuccess: async (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      try {
        localStorage.setItem(
          SIGNATURE_KEY,
          JSON.stringify({ name: vetName.trim(), license: vetLicense.trim() }),
        );
      } catch {
        // Modo privado: simplemente no se recuerda la firma.
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["pet", slug] }),
        queryClient.invalidateQueries({ queryKey: ["public-pet", slug] }),
      ]);
      toast.success(editing ? "Registro actualizado." : "Registro guardado y firmado.");
      onOpenChange(false);
    },
    onError: () => toast.error("No se pudo guardar el registro. Probá de nuevo."),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    saveMutation.mutate();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto rounded-t-3xl">
        <form onSubmit={submit} className="mx-auto flex max-w-md flex-col gap-4 pb-2">
          <SheetHeader className="text-left">
            <SheetTitle className="text-xl font-extrabold">
              {editing ? "Editar Registro Sanitario" : "Nuevo Registro Sanitario"}
            </SheetTitle>
            <SheetDescription>
              {editing ? `Modificá los datos del registro de ${petName}.` : `Para ${petName}.`}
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
            <input
              name="title"
              required
              maxLength={100}
              autoComplete="off"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="field"
            />
          </FormField>
          <FormField label={labels.batchLabel}>
            <input
              name="batch"
              maxLength={100}
              autoComplete="off"
              value={batch}
              onChange={(e) => setBatch(e.target.value)}
              className="field"
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label={labels.dateLabel}>
              <input
                name="applied_on"
                type="date"
                required
                value={appliedOn}
                onChange={(e) => handleAppliedOnChange(e.target.value)}
                className="field"
              />
            </FormField>
            <FormField label={labels.nextLabel}>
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
            <textarea
              name="notes"
              maxLength={1000}
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="field h-auto py-2.5"
            />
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
            disabled={saveMutation.isPending}
            className="btn-big sticky bottom-0 bg-primary text-primary-foreground shadow-lg shadow-primary/30"
          >
            {saveMutation.isPending
              ? "Guardando…"
              : editing
                ? "Guardar cambios"
                : "Guardar y firmar"}
          </button>
        </form>
      </SheetContent>
    </Sheet>
  );
}

type CertKind = "health_travel" | "deworming" | "microchip";

function resolveCertificateTypeOption(): string {
  const byCert = RECORD_TYPES.find((t) => t.trim().toLowerCase().startsWith("cert"));
  if (byCert) return byCert;
  return RECORD_TYPES[0] ?? "Certificado";
}

function CertificateSheet({
  open,
  onOpenChange,
  today,
  slug,
  pet,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  today: string;
  slug: string;
  pet: {
    name: string;
    species: string;
    breed: string;
    sex: string;
    neutered: boolean;
    color: string;
    microchip: string;
    tutor_name: string;
    tutor_whatsapp: string;
  };
}) {
  const queryClient = useQueryClient();
  const add = useServerFn(addHealthRecord);

  const [certKind, setCertKind] = useState<CertKind>("health_travel");
  const [clinicName, setClinicName] = useState("Clínica Veterinaria Animal House");
  const [city, setCity] = useState("Corrientes Capital, Corrientes");
  const [issueDate, setIssueDate] = useState(today);
  const [ownerDni, setOwnerDni] = useState("");
  const [ownerAddress, setOwnerAddress] = useState("");
  const [ageText, setAgeText] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [destination, setDestination] = useState("");
  const [rabiesInfo, setRabiesInfo] = useState("");
  const [dewormInfo, setDewormInfo] = useState("");
  const [extraNotes, setExtraNotes] = useState("");
  const [vetName, setVetName] = useState("");
  const [vetLicense, setVetLicense] = useState("");
  const [savedToHistory, setSavedToHistory] = useState(false);

  useEffect(() => {
    if (!open) return;
    setIssueDate(today);
    setSavedToHistory(false);
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(SIGNATURE_KEY) ?? "null");
      if (saved && typeof saved === "object") {
        if ("name" in saved && saved.name) setVetName(String(saved.name));
        if ("license" in saved && saved.license) setVetLicense(String(saved.license));
      }
    } catch {
      // Sin firma guardada.
    }
  }, [open, today]);

  const certTitle =
    certKind === "deworming"
      ? "Certificado de Desparasitación"
      : certKind === "microchip"
        ? "Constancia de Lectura / Identificación por Microchip"
        : "Certificado Veterinario de Buena Salud y Traslado";

  const declarationText =
    certKind === "deworming"
      ? "Certifico que el animal detallado fue tratado con antiparasitario bajo supervisión profesional, sin reacciones adversas inmediatas al momento del control."
      : certKind === "microchip"
        ? "Certifico que se realizó la lectura del dispositivo electrónico de identificación (microchip) consignado en la presente ficha, verificando su correspondencia con el ejemplar examinado."
        : "Certifico que, al momento del examen clínico, el animal no presenta signos aparentes de enfermedades infectocontagiosas ni parasitarias externas evidentes, encontrándose en buen estado general y apto para su traslado.";

  const saveMutation = useMutation({
    mutationFn: async () => {
      const details: string[] = [];
      if (destination.trim()) details.push(`Destino/Motivo: ${destination.trim()}`);
      if (ageText.trim()) details.push(`Edad: ${ageText.trim()}`);
      if (weightKg.trim()) details.push(`Peso: ${weightKg.trim()}`);
      if (rabiesInfo.trim()) details.push(`Antirrábica: ${rabiesInfo.trim()}`);
      if (dewormInfo.trim()) details.push(`Desparasitación: ${dewormInfo.trim()}`);
      if (extraNotes.trim()) details.push(`Observaciones: ${extraNotes.trim()}`);

      return add({
        data: {
          slug,
          type: resolveCertificateTypeOption(),
          title: certTitle,
          batch: "",
          applied_on: issueDate || today,
          next_due: null,
          notes: details.join(" | ").slice(0, 1000),
          vet_name: vetName.trim(),
          vet_license: vetLicense.trim(),
        },
      });
    },
    onSuccess: async (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSavedToHistory(true);
      try {
        localStorage.setItem(
          SIGNATURE_KEY,
          JSON.stringify({ name: vetName.trim(), license: vetLicense.trim() }),
        );
      } catch {
        // Modo privado.
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["pet", slug] }),
        queryClient.invalidateQueries({ queryKey: ["public-pet", slug] }),
      ]);
      toast.success("Certificado guardado en el historial.");
    },
    onError: () => toast.error("No se pudo guardar el certificado en el historial."),
  });

  function handleSaveToHistory() {
    if (!vetName.trim() || !vetLicense.trim()) {
      toast.error("Completá tu nombre y matrícula antes de guardar.");
      return;
    }
    saveMutation.mutate();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="max-h-[95dvh] overflow-y-auto rounded-t-3xl print:static print:max-h-none print:overflow-visible print:rounded-none print:border-0 print:bg-white print:p-0 print:shadow-none"
      >
        <div className="mx-auto max-w-2xl space-y-5 pb-6 print:max-w-none print:space-y-4 print:pb-0">
          <div className="print:hidden">
            <SheetHeader className="text-left">
              <SheetTitle className="text-xl font-extrabold">Emitir Certificado</SheetTitle>
              <SheetDescription>
                Completá los datos, guardalo en el historial y después tocá Imprimir para generar la hoja A4 o PDF.
              </SheetDescription>
            </SheetHeader>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormField label="Modelo">
                <select
                  value={certKind}
                  onChange={(e) => {
                    setCertKind(e.target.value as CertKind);
                    setSavedToHistory(false);
                  }}
                  className="field"
                >
                  <option value="health_travel">Buena salud / Traslado</option>
                  <option value="deworming">Desparasitación</option>
                  <option value="microchip">Microchip</option>
                </select>
              </FormField>
              <FormField label="Lugar de emisión">
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="field"
                />
              </FormField>
              <FormField label="Fecha">
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="field"
                />
              </FormField>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormField label="Clínica / Consultorio">
                <input
                  value={clinicName}
                  onChange={(e) => setClinicName(e.target.value)}
                  className="field"
                />
              </FormField>
              <FormField label="DNI / Pasaporte tutor">
                <input
                  value={ownerDni}
                  onChange={(e) => setOwnerDni(e.target.value)}
                  placeholder="Ej: 35.123.456"
                  className="field"
                />
              </FormField>
              <FormField label="Domicilio tutor">
                <input
                  value={ownerAddress}
                  onChange={(e) => setOwnerAddress(e.target.value)}
                  placeholder="Calle y altura"
                  className="field"
                />
              </FormField>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormField label="Edad / Nacimiento">
                <input
                  value={ageText}
                  onChange={(e) => setAgeText(e.target.value)}
                  placeholder="Ej: 4 años"
                  className="field"
                />
              </FormField>
              <FormField label="Peso (kg)">
                <input
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="Ej: 18,5 kg"
                  className="field"
                />
              </FormField>
              <FormField label="Destino / Motivo">
                <input
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="Ej: Traslado nacional"
                  className="field"
                />
              </FormField>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Antirrábica (lote / fecha / vto)">
                <input
                  value={rabiesInfo}
                  onChange={(e) => setRabiesInfo(e.target.value)}
                  placeholder="Opcional"
                  className="field"
                />
              </FormField>
              <FormField label="Antiparasitario (principio / fecha)">
                <input
                  value={dewormInfo}
                  onChange={(e) => setDewormInfo(e.target.value)}
                  placeholder="Opcional"
                  className="field"
                />
              </FormField>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <FormField label="Observaciones adicionales">
                  <textarea
                    rows={2}
                    value={extraNotes}
                    onChange={(e) => setExtraNotes(e.target.value)}
                    className="field h-auto py-2"
                  />
                </FormField>
              </div>
              <FormField label="Veterinario/a">
                <input
                  value={vetName}
                  onChange={(e) => setVetName(e.target.value)}
                  className="field"
                />
              </FormField>
              <FormField label="Matrícula">
                <input
                  value={vetLicense}
                  onChange={(e) => setVetLicense(e.target.value)}
                  className="field"
                />
              </FormField>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleSaveToHistory}
                disabled={saveMutation.isPending || savedToHistory}
                className={`btn-big h-11 w-full text-sm ${
                  savedToHistory
                    ? "border border-primary/40 bg-primary-soft text-primary-deep"
                    : "bg-primary text-primary-foreground"
                }`}
              >
                <FileText className="size-4" />
                {saveMutation.isPending
                  ? "Guardando…"
                  : savedToHistory
                    ? "Guardado en historial ✓"
                    : "Guardar en historial"}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-big h-11 w-full border border-primary/30 bg-card text-sm text-primary-deep"
              >
                <Printer className="size-4" />
                Imprimir / PDF
              </button>
            </div>
          </div>

          <article className="rounded-2xl border-2 border-foreground/20 bg-white p-6 text-black print:rounded-none print:border print:border-black/40 print:p-8">
            <header className="flex items-start justify-between gap-4 border-b border-black/20 pb-4">
              <div>
                <p className="text-xs font-bold tracking-widest uppercase text-black/60">
                  {clinicName || "Consultorio Veterinario"}
                </p>
                <h3 className="mt-1 text-xl font-extrabold">{certTitle}</h3>
                <p className="mt-1 text-xs text-black/70">
                  {city} · Fecha: {issueDate ? formatDate(issueDate) : "—"}
                </p>
              </div>
              <div className="text-right text-[11px] text-black/60">
                <p className="font-mono">Ficha: {slug}</p>
                <p>AnimalLife</p>
              </div>
            </header>

            <section className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
              <p>
                <strong>Tutor/a:</strong> {pet.tutor_name}
              </p>
              <p>
                <strong>DNI/Pasaporte:</strong> {ownerDni || "________________"}
              </p>
              <p className="col-span-2">
                <strong>Domicilio:</strong>{" "}
                {ownerAddress || "__________________________________________"}
              </p>
              <p>
                <strong>WhatsApp:</strong> {formatWhatsapp(pet.tutor_whatsapp)}
              </p>
              {destination ? (
                <p>
                  <strong>Destino/Motivo:</strong> {destination}
                </p>
              ) : null}
            </section>

            <section className="mt-4 rounded-xl border border-black/15 p-3.5 text-sm">
              <p className="text-xs font-extrabold uppercase text-black/60">
                Identificación del animal
              </p>
              <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-3">
                <p>
                  <strong>Nombre:</strong> {pet.name}
                </p>
                <p>
                  <strong>Especie:</strong> {pet.species}
                </p>
                <p>
                  <strong>Raza:</strong> {pet.breed || "—"}
                </p>
                <p>
                  <strong>Sexo:</strong> {pet.sex}
                </p>
                <p>
                  <strong>Estado:</strong> {neuteredLabel(pet.sex, pet.neutered)}
                </p>
                <p>
                  <strong>Pelaje:</strong> {pet.color || "—"}
                </p>
                <p>
                  <strong>Edad:</strong> {ageText || "—"}
                </p>
                <p>
                  <strong>Peso:</strong> {weightKg || "—"}
                </p>
                <p className="font-mono text-xs">
                  <strong>Chip:</strong> {formatMicrochip(pet.microchip)}
                </p>
              </div>
            </section>

            <p className="mt-4 text-sm leading-relaxed">{declarationText}</p>

            {rabiesInfo || dewormInfo || extraNotes ? (
              <div className="mt-3 space-y-1 text-xs text-black/85">
                {rabiesInfo ? (
                  <p>
                    <strong>Vacuna antirrábica:</strong> {rabiesInfo}
                  </p>
                ) : null}
                {dewormInfo ? (
                  <p>
                    <strong>Desparasitación:</strong> {dewormInfo}
                  </p>
                ) : null}
                {extraNotes ? (
                  <p>
                    <strong>Observaciones:</strong> {extraNotes}
                  </p>
                ) : null}
              </div>
            ) : null}

            <footer className="mt-10 flex items-end justify-between gap-6 pt-4">
              <p className="text-[11px] text-black/60">
                Documento orientativo de uso profesional. Para traslados internacionales o
                requisitos oficiales vigentes, verificar normativa SENASA correspondiente.
              </p>
              <div className="w-56 shrink-0 border-t border-black pt-1.5 text-center text-xs">
                <p className="font-bold">{vetName || "Firma y aclaración"}</p>
                <p className="text-black/70">
                  {vetLicense ? `MP ${vetLicense}` : "Matrícula profesional"}
                </p>
              </div>
            </footer>
          </article>
        </div>
      </SheetContent>
    </Sheet>
  );
}
