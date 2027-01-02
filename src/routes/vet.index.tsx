import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ChevronRight, Plus, Search, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { AppNav } from "@/components/app-nav";
import { BottomBar, Page, PanelHeader } from "@/components/brand";
import { FormField, formText } from "@/components/form-bits";
import { PetPhoto, formatMicrochip } from "@/components/pet-bits";
import { PetNotFound, RouteError } from "@/components/route-states";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { petsQuery } from "@/lib/pet-queries";
import { SEXES, SPECIES } from "@/lib/pet-rules";
import { createPet } from "@/lib/pets.functions";

export const Route = createFileRoute("/vet/")({
  validateSearch: z.object({ q: z.string().optional() }),
  loaderDeps: ({ search }) => ({ q: search.q ?? "" }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(petsQuery(deps.q)),
  head: () => ({
    meta: [
      { title: "Panel veterinario | AnimalLife" },
      {
        name: "description",
        content: "Buscá mascotas por microchip o QR, dalas de alta y cargá registros sanitarios.",
      },
      { property: "og:title", content: "Panel veterinario | AnimalLife" },
      {
        property: "og:description",
        content: "Buscá mascotas por microchip o QR, dalas de alta y cargá registros sanitarios.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: VetPanel,
  errorComponent: RouteError,
  notFoundComponent: PetNotFound,
});

function VetPanel() {
  const { q = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [text, setText] = useState(q);
  const [creating, setCreating] = useState(false);
  const { data: pets = [], isPlaceholderData } = useQuery({
    ...petsQuery(q),
    placeholderData: keepPreviousData,
  });

  function search(value: string) {
    setText(value);
    void navigate({ to: ".", search: value.trim() ? { q: value } : {}, replace: true });
  }

  return (
    <div className="min-h-screen bg-background">
      <PanelHeader title="Veterinario" back={{ to: "/", label: "Volver al inicio" }} />
      <Page withBar>
        <div className="mb-4">
          <AppNav active="vet" />
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={text}
            onChange={(e) => search(e.target.value)}
            placeholder="Microchip (15 dígitos) o código QR"
            aria-label="Buscar por microchip o código QR"
            autoComplete="off"
            className="field h-14 rounded-2xl pr-12 pl-12 text-lg font-semibold"
          />
          {text ? (
            <button
              type="button"
              onClick={() => search("")}
              aria-label="Borrar búsqueda"
              className="absolute top-1/2 right-2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
            >
              <X className="size-5" />
            </button>
          ) : null}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          También podés pegar el enlace del QR o escribir el nombre.
        </p>

        <h1 className="mt-6 text-sm font-extrabold tracking-wide text-muted-foreground uppercase">
          {q.trim() ? "Resultados" : "Últimas mascotas registradas"}
        </h1>

        {pets.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-dashed p-6 text-center">
            <p className="font-bold">No hay mascotas con ese dato</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Revisá los dígitos o dala de alta con “+ Nueva Mascota”.
            </p>
          </div>
        ) : (
          <ul className={`mt-3 flex flex-col gap-2 ${isPlaceholderData ? "opacity-60" : ""}`}>
            {pets.map((pet) => (
              <li key={pet.id}>
                <Link
                  to="/vet/$slug"
                  params={{ slug: pet.qr_slug }}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-card p-3 transition hover:border-primary active:scale-[0.99]"
                >
                  <PetPhoto url={pet.photo_url} name={pet.name} className="size-14 rounded-xl" />
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-lg font-extrabold">{pet.name}</span>
                      {pet.is_lost ? (
                        <span className="shrink-0 rounded-full bg-destructive px-2 py-0.5 text-[11px] font-extrabold text-destructive-foreground">
                          PERDIDO
                        </span>
                      ) : null}
                    </span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {pet.species} · {pet.breed || "Sin raza"} · {pet.tutor_name}
                    </span>
                    <span className="block truncate font-mono text-xs text-muted-foreground">
                      {formatMicrochip(pet.microchip)}
                    </span>
                  </span>
                  <ChevronRight className="size-5 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Page>

      <BottomBar>
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="btn-big bg-primary text-primary-foreground shadow-lg shadow-primary/30"
        >
          <Plus className="size-6 shrink-0" />
          Nueva Mascota
        </button>
      </BottomBar>

      <NewPetSheet open={creating} onOpenChange={setCreating} />
    </div>
  );
}

function NewPetSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const create = useServerFn(createPet);
  const mutation = useMutation({
    mutationFn: create,
    onSuccess: async (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["pets"] });
      toast.success("Mascota registrada. Ya tiene su enlace QR.");
      onOpenChange(false);
      void navigate({ to: "/vet/$slug", params: { slug: result.qr_slug } });
    },
    onError: () => toast.error("No se pudo guardar la mascota. Probá de nuevo."),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    mutation.mutate({
      data: {
        microchip: formText(form, "microchip"),
        name: formText(form, "name"),
        species: formText(form, "species"),
        breed: formText(form, "breed"),
        sex: formText(form, "sex"),
        neutered: formText(form, "neutered") === "si",
        color: formText(form, "color"),
        medical_alert: formText(form, "medical_alert"),
        tutor_name: formText(form, "tutor_name"),
        tutor_whatsapp: formText(form, "tutor_whatsapp"),
      },
    });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto rounded-t-3xl">
        <form onSubmit={submit} className="mx-auto flex max-w-md flex-col gap-4 pb-2">
          <SheetHeader className="text-left">
            <SheetTitle className="text-xl font-extrabold">Nueva Mascota</SheetTitle>
            <SheetDescription>Al guardar se genera su enlace QR único.</SheetDescription>
          </SheetHeader>

          <FormField label="Código de microchip" hint="15 dígitos, ISO 11784/11785.">
            <input
              name="microchip"
              required
              inputMode="numeric"
              pattern="[0-9]{15}"
              maxLength={15}
              title="El microchip debe tener exactamente 15 dígitos"
              autoComplete="off"
              className="field font-mono text-lg tracking-wider"
            />
          </FormField>
          <FormField label="Nombre">
            <input name="name" required maxLength={60} autoComplete="off" className="field" />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Especie">
              <select name="species" required className="field">
                {SPECIES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Sexo">
              <select name="sex" required className="field">
                {SEXES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Raza">
              <input name="breed" maxLength={60} autoComplete="off" className="field" />
            </FormField>
            <FormField label="Castrado">
              <select name="neutered" required className="field">
                <option value="si">Sí</option>
                <option value="no">No</option>
              </select>
            </FormField>
          </div>
          <FormField label="Color">
            <input name="color" maxLength={60} autoComplete="off" className="field" />
          </FormField>
          <FormField label="Alerta médica crítica" hint="Opcional. Ej: Alérgico a dipirona.">
            <input name="medical_alert" maxLength={200} autoComplete="off" className="field" />
          </FormField>
          <FormField label="Nombre del tutor">
            <input name="tutor_name" required maxLength={80} autoComplete="off" className="field" />
          </FormField>
          <FormField
            label="WhatsApp del tutor"
            hint="Con código de área, sin 0 ni 15. Ej: 11 5555 1234."
          >
            <input
              name="tutor_whatsapp"
              required
              type="tel"
              inputMode="tel"
              autoComplete="off"
              className="field"
            />
          </FormField>

          <button
            type="submit"
            disabled={mutation.isPending}
            className="btn-big sticky bottom-0 bg-primary text-primary-foreground shadow-lg shadow-primary/30"
          >
            {mutation.isPending ? "Guardando…" : "Guardar y generar QR"}
          </button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
