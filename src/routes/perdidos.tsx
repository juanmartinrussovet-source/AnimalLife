import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  Check,
  ChevronRight,
  HeartHandshake,
  Share2,
  ShieldAlert,
} from "lucide-react";
import { AppNav } from "@/components/app-nav";
import { Brand } from "@/components/brand";
import { listLostPets } from "@/lib/pets.functions";

type FeedPetRow = {
  id?: string;
  qr_slug: string;
  name: string;
  species?: string;
  breed?: string | null;
  color?: string | null;
  photo_url?: string | null;
  medical_alert?: string | null;
  is_lost?: boolean;
  recovered_at?: string | null;
};

type FeedFilter = "all" | "lost" | "rescued";

export const Route = createFileRoute("/perdidos")({
  head: () => ({
    meta: [{ title: "Muro de perdidos y rescatados | AnimalLife" }],
  }),
  loader: async () => {
    const rawPets = (await listLostPets()) as FeedPetRow[];
    return { pets: rawPets };
  },
  component: PerdidosFeedPage,
});

function buildShareText(pet: FeedPetRow, origin: string) {
  const details = [pet.species, pet.breed, pet.color].filter(Boolean).join(" · ");
  const url = `${origin}/p/${pet.qr_slug}`;
  return `🚨 PERDIDA: ${pet.name}${details ? ` (${details})` : ""}. Si la viste, entrá a su ficha QR: ${url}`;
}

function PerdidosFeedPage() {
  const { pets } = Route.useLoaderData();
  const [filter, setFilter] = useState<FeedFilter>("all");
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const lostPets = useMemo(
    () => pets.filter((pet) => Boolean(pet.is_lost)),
    [pets],
  );
  const rescuedPets = useMemo(
    () => pets.filter((pet) => !pet.is_lost && Boolean(pet.recovered_at)),
    [pets],
  );

  const showLost = filter === "all" || filter === "lost";
  const showRescued = filter === "all" || filter === "rescued";

  async function handleShare(pet: FeedPetRow) {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const text = buildShareText(pet, origin);

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `Perdida: ${pet.name}`,
          text,
          url: `${origin}/p/${pet.qr_slug}`,
        });
        return;
      } catch {
        // Si el usuario cancela el sheet nativo, caemos al portapapeles.
      }
    }

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      setCopiedSlug(pet.qr_slug);
      window.setTimeout(() => setCopiedSlug(null), 2000);
    }
  }

  return (
    <div className="min-h-screen bg-linear-to-b from-primary-soft to-background to-40%">
      <main className="mx-auto max-w-xl px-4 pt-8 pb-14">
        <div className="flex flex-col gap-4">
          <Brand />
          <AppNav active="perdidos" />
        </div>

        <header className="mt-7">
          <h1 className="text-2xl font-extrabold tracking-tight">
            Muro de perdidos y rescatados
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Consultá avisos activos, difundí en grupos de vecinos y acompañá los reencuentros.
          </p>

          <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Filtrar muro">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={
                filter === "all"
                  ? "rounded-full bg-foreground px-3.5 py-1.5 text-xs font-bold text-background"
                  : "rounded-full border bg-card px-3.5 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
              }
            >
              Todos ({lostPets.length + rescuedPets.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("lost")}
              className={
                filter === "lost"
                  ? "rounded-full bg-destructive px-3.5 py-1.5 text-xs font-bold text-destructive-foreground"
                  : "rounded-full border bg-card px-3.5 py-1.5 text-xs font-semibold text-muted-foreground hover:text-destructive"
              }
            >
              Perdidos ahora ({lostPets.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("rescued")}
              className={
                filter === "rescued"
                  ? "rounded-full bg-primary-deep px-3.5 py-1.5 text-xs font-bold text-white"
                  : "rounded-full border bg-card px-3.5 py-1.5 text-xs font-semibold text-muted-foreground hover:text-primary-deep"
              }
            >
              Rescatados ({rescuedPets.length})
            </button>
          </div>
        </header>

        {showLost && (
          <section className="mt-7">
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-5" />
              <h2 className="text-lg font-extrabold tracking-tight">Perdidos ahora</h2>
            </div>

            {lostPets.length === 0 ? (
              <div className="mt-3 rounded-2xl border bg-card p-6 text-center text-sm text-muted-foreground">
                No hay mascotas reportadas como perdidas en este momento.
              </div>
            ) : (
              <div className="mt-3 flex flex-col gap-5">
                {lostPets.map((pet) => (
                  <article
                    key={pet.qr_slug}
                    className="overflow-hidden rounded-3xl border border-destructive/35 bg-card shadow-sm"
                  >
                    <div className="relative aspect-[4/3] w-full bg-muted">
                      {pet.photo_url ? (
                        <img
                          src={pet.photo_url}
                          alt={pet.name}
                          className="size-full object-cover"
                        />
                      ) : (
                        <div className="flex size-full items-center justify-center bg-destructive/10 text-sm font-bold text-destructive">
                          Sin foto cargada · QR {pet.qr_slug}
                        </div>
                      )}
                      <span className="absolute top-3 left-3 rounded-full bg-destructive px-3 py-1 text-xs font-extrabold tracking-wide text-destructive-foreground shadow-sm">
                        PERDIDA
                      </span>
                    </div>

                    <div className="p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="truncate text-xl font-extrabold">{pet.name}</h3>
                          <p className="text-sm text-muted-foreground">
                            {[pet.species, pet.breed, pet.color].filter(Boolean).join(" · ") ||
                              `Código: ${pet.qr_slug}`}
                          </p>
                        </div>
                      </div>

                      {pet.medical_alert && (
                        <div className="mt-3 flex items-start gap-2 rounded-2xl bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                          <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                          <span>{pet.medical_alert}</span>
                        </div>
                      )}

                      <div className="mt-4 flex items-center gap-2">
                        <Link
                          to="/p/$slug"
                          params={{ slug: pet.qr_slug }}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-foreground px-4 py-2.5 text-sm font-bold text-background transition hover:opacity-90"
                        >
                          <span>Ver ficha y avisar</span>
                          <ChevronRight className="size-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleShare(pet)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border bg-background px-3.5 py-2.5 text-sm font-semibold transition hover:border-primary"
                        >
                          {copiedSlug === pet.qr_slug ? (
                            <>
                              <Check className="size-4 text-primary-deep" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Share2 className="size-4" />
                              <span>Difundir</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {showRescued && (
          <section className="mt-9">
            <div className="flex items-center gap-2 text-primary-deep">
              <HeartHandshake className="size-5" />
              <h2 className="text-lg font-extrabold tracking-tight">Rescatados y reencontrados</h2>
            </div>

            {rescuedPets.length === 0 ? (
              <div className="mt-3 rounded-2xl border bg-card p-5 text-sm text-muted-foreground">
                Todavía no hay reencuentros registrados con fecha. Cuando agreguemos{" "}
                <code className="text-foreground">recovered_at</code> en{" "}
                <code className="text-foreground">pets</code>, las historias de final feliz van a
                quedar acá en el muro.
              </div>
            ) : (
              <div className="mt-3 flex flex-col gap-3">
                {rescuedPets.map((pet) => (
                  <Link
                    key={pet.qr_slug}
                    to="/p/$slug"
                    params={{ slug: pet.qr_slug }}
                    className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 rounded-2xl border bg-card p-3.5 shadow-sm transition hover:border-primary"
                  >
                    {pet.photo_url ? (
                      <img
                        src={pet.photo_url}
                        alt={pet.name}
                        className="size-14 rounded-xl object-cover"
                      />
                    ) : (
                      <div className="flex size-14 items-center justify-center rounded-xl bg-primary-soft text-xs font-bold text-primary-deep">
                        OK
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-bold">{pet.name}</span>
                        <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-bold text-primary-deep">
                          REENCONTRADO
                        </span>
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {[pet.species, pet.breed, pet.color].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <ChevronRight className="size-5 text-muted-foreground" />
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
