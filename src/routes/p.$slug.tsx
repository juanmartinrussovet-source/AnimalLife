import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { LoaderCircle, MapPin, MessageCircle, ShieldCheck, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { BottomBar, Brand } from "@/components/brand";
import { Fact, PetPhoto } from "@/components/pet-bits";
import { PetNotFound, RouteError } from "@/components/route-states";
import { publicPetQuery } from "@/lib/pet-queries";
import { finderMessage, neuteredLabel, rabiesLabel, whatsappLink } from "@/lib/pet-rules";

export const Route = createFileRoute("/p/$slug")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(publicPetQuery(params.slug)),
  head: ({ loaderData }) => {
    const title = loaderData
      ? `${loaderData.name}${loaderData.isLost ? " · PERDIDO" : ""} | AnimalLife`
      : "Mascota | AnimalLife";
    const description = loaderData
      ? `Identificación digital de ${loaderData.name}. Si lo encontraste, avisale a su tutor por WhatsApp.`
      : "Identificación digital AnimalLife.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
        // Tag pages are reached by scanning the QR, not from search engines.
        { name: "robots", content: "noindex, nofollow" },
      ],
    };
  },
  component: PublicPet,
  errorComponent: RouteError,
  notFoundComponent: PetNotFound,
});

function PublicPet() {
  const { slug } = Route.useParams();
  const { data: pet } = useSuspenseQuery(publicPetQuery(slug));
  const [locating, setLocating] = useState(false);

  const plainLink = whatsappLink(pet.tutorWhatsapp, finderMessage(pet.name));

  function notifyWithLocation() {
    if (!("geolocation" in navigator)) {
      toast.error("Este teléfono no permite compartir la ubicación. Usá el otro botón.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        window.location.href = whatsappLink(
          pet.tutorWhatsapp,
          finderMessage(pet.name, position.coords),
        );
      },
      () => {
        setLocating(false);
        toast.error(
          "No pudimos obtener tu ubicación. Dale permiso al navegador o avisá sin ubicación.",
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {pet.isLost ? (
        <div
          role="alert"
          className="lost-pulse sticky top-0 z-20 bg-destructive px-4 py-3.5 text-center text-base font-extrabold text-destructive-foreground"
        >
          ⚠️ Mascota reportada como PERDIDA
        </div>
      ) : (
        <div className="sticky top-0 z-20 flex items-center justify-center gap-2 bg-primary px-4 py-3.5 text-center text-base font-extrabold text-primary-foreground">
          <ShieldCheck className="size-5 shrink-0" />
          Identificación Digital Verificada
        </div>
      )}

      <main className="mx-auto max-w-md px-4 pt-4 pb-48">
        <PetPhoto
          url={pet.photoUrl}
          name={pet.name}
          priority
          className="aspect-square w-full rounded-3xl"
        />

        <h1 className="mt-4 text-4xl font-extrabold tracking-tight">{pet.name}</h1>
        <p className="mt-1 text-base font-medium text-muted-foreground">
          {pet.isLost
            ? "Su familia lo está buscando. Si está con vos, avisales ahora."
            : "Mascota identificada con microchip y código QR."}
        </p>

        {pet.medicalAlert ? (
          <div className="mt-4 rounded-2xl border-2 border-warning-border bg-warning p-4 text-warning-foreground">
            <p className="flex items-center gap-2 text-xs font-extrabold tracking-wide uppercase">
              <TriangleAlert className="size-4 shrink-0" />
              Alerta médica crítica
            </p>
            <p className="mt-1 text-lg font-extrabold">{pet.medicalAlert}</p>
          </div>
        ) : null}

        <dl className="mt-4 grid grid-cols-2 gap-2">
          <Fact label="Especie" value={pet.species} />
          <Fact label="Raza" value={pet.breed} />
          <Fact label="Sexo" value={pet.sex} />
          <Fact label="Castración" value={neuteredLabel(pet.sex, pet.neutered)} />
          <Fact label="Color" value={pet.color} />
          <Fact label="Vacuna antirrábica" value={rabiesLabel(pet.rabies)} />
        </dl>

        <div className="mt-8 flex justify-center opacity-80">
          <Brand small />
        </div>
      </main>

      <BottomBar>
        <button
          type="button"
          onClick={notifyWithLocation}
          disabled={locating}
          className="btn-big min-h-18 bg-primary text-lg text-primary-foreground shadow-lg shadow-primary/30"
        >
          {locating ? (
            <LoaderCircle className="size-6 shrink-0 animate-spin" />
          ) : (
            <MapPin className="size-6 shrink-0" />
          )}
          {locating
            ? "Obteniendo tu ubicación…"
            : "Avisar al tutor por WhatsApp con mi ubicación GPS actual"}
        </button>
        <a
          href={plainLink}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-big border-2 border-primary bg-background text-primary-deep"
        >
          <MessageCircle className="size-5 shrink-0" />
          Enviar WhatsApp sin ubicación
        </a>
      </BottomBar>
    </div>
  );
}
