import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowLeft, ChevronRight, HeartHandshake } from "lucide-react";
import { Brand } from "@/components/brand";
import { listLostPets } from "@/lib/pets.functions";

type LostPetRow = {
  id?: string;
  qr_slug: string;
  name: string;
  species?: string;
  breed?: string | null;
  color?: string | null;
  photo_url?: string | null;
  is_lost?: boolean;
};

export const Route = createFileRoute("/perdidos")({
  head: () => ({
    meta: [{ title: "Perdidos y rescatados | AnimalLife" }],
  }),
  loader: async () => {
    const lostPets = (await listLostPets()) as LostPetRow[];
    return { lostPets };
  },
  component: PerdidosPage,
});

function PerdidosPage() {
  const { lostPets } = Route.useLoaderData();

  return (
    <div className="min-h-screen bg-linear-to-b from-primary-soft to-background to-40%">
      <main className="mx-auto max-w-2xl px-4 pt-8 pb-12">
        <div className="flex items-center justify-between gap-4">
          <Brand />
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl border bg-card px-3 py-2 text-sm font-medium shadow-sm transition hover:border-primary"
          >
            <ArrowLeft className="size-4" />
            Inicio
          </Link>
        </div>

        <section className="mt-8">
          <div className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="size-5" />
            <h1 className="text-2xl font-extrabold tracking-tight">Mascotas perdidas ahora</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Listado en tiempo real de mascotas marcadas en modo PERDIDO. Tocá una ficha para ver su
            chapita y avisar por WhatsApp.
          </p>

          {lostPets.length === 0 ? (
            <div className="mt-4 rounded-2xl border bg-card p-6 text-center text-sm text-muted-foreground">
              No hay mascotas reportadas como perdidas en este momento.
            </div>
          ) : (
            <div className="mt-4 flex flex-col gap-3">
              {lostPets.map((pet) => (
                <Link
                  key={pet.qr_slug}
                  to="/p/$slug"
                  params={{ slug: pet.qr_slug }}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-2xl border border-destructive/40 bg-card p-4 shadow-sm transition hover:border-destructive"
                >
                  {pet.photo_url ? (
                    <img
                      src={pet.photo_url}
                      alt={pet.name}
                      className="size-14 rounded-xl object-cover"
                    />
                  ) : (
                    <div className="flex size-14 items-center justify-center rounded-xl bg-destructive/10 text-xs font-bold text-destructive">
                      QR
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-bold">{pet.name}</span>
                      <span className="rounded-full bg-destructive px-2 py-0.5 text-[11px] font-bold text-destructive-foreground">
                        PERDIDA
                      </span>
                    </div>
                    <p className="truncate text-sm text-muted-foreground">
                      {[pet.species, pet.breed, pet.color].filter(Boolean).join(" · ") ||
                        `Código: ${pet.qr_slug}`}
                    </p>
                  </div>
                  <ChevronRight className="size-5 text-muted-foreground" />
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="mt-10">
          <div className="flex items-center gap-2 text-primary-deep">
            <HeartHandshake className="size-5" />
            <h2 className="text-xl font-extrabold tracking-tight">Rescatados y reencontrados</h2>
          </div>
          <div className="mt-3 rounded-2xl border bg-card p-5 text-sm text-muted-foreground">
            Todavía no hay historial de reencuentros guardado en la base. Cuando agreguemos la
            fecha de rescate (por ejemplo <code className="text-foreground">recovered_at</code> en{" "}
            <code className="text-foreground">pets</code>), acá van a aparecer automáticamente los
            casos resueltos.
          </div>
        </section>
      </main>
    </div>
  );
}
