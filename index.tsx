import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, HeartHandshake, QrCode, Stethoscope } from "lucide-react";
import { Brand } from "@/components/brand";

const description =
  "Identificación digital para perros y gatos con microchip y código QR: carnet sanitario, vacunas y aviso de extravío por WhatsApp.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AnimalLife by Clínica Veterinaria Animal House" },
      { name: "description", content: description },
      { property: "og:title", content: "AnimalLife by Clínica Veterinaria Animal House" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const cardClass =
  "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-2xl border bg-card p-4 shadow-sm transition hover:border-primary active:scale-[0.99]";
const iconClass =
  "flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary-deep";

function Index() {
  return (
    <div className="min-h-screen bg-linear-to-b from-primary-soft to-background to-40%">
      <main className="mx-auto max-w-md px-4 pt-8 pb-10">
        <Brand />
        <h1 className="mt-8 text-3xl leading-tight font-extrabold tracking-tight text-balance">
          La identidad digital de tu mascota, en su chapita.
        </h1>
        <p className="mt-3 text-base text-muted-foreground">
          Microchip de 15 dígitos y código QR único para perros y gatos. Si se pierde, quien la
          encuentre te avisa por WhatsApp con su ubicación.
        </p>

        <nav className="mt-8 flex flex-col gap-3" aria-label="Pantallas">
          <Link to="/vet" className={cardClass}>
            <span className={iconClass}>
              <Stethoscope className="size-6" />
            </span>
            <span className="min-w-0">
              <span className="block font-bold">Panel veterinario</span>
              <span className="block text-sm text-muted-foreground">
                Buscar por microchip, dar de alta y cargar registros sanitarios.
              </span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" />
          </Link>
          <Link to="/tutor" className={cardClass}>
            <span className={iconClass}>
              <HeartHandshake className="size-6" />
            </span>
            <span className="min-w-0">
              <span className="block font-bold">Panel del tutor</span>
              <span className="block text-sm text-muted-foreground">
                Carnet digital, próximas vacunas y modo PERDIDO.
              </span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" />
          </Link>
          <Link to="/p/$slug" params={{ slug: "rocco-7k2m9x" }} className={cardClass}>
            <span className={iconClass}>
              <QrCode className="size-6" />
            </span>
            <span className="min-w-0">
              <span className="block font-bold">Vista pública de ejemplo</span>
              <span className="block text-sm text-muted-foreground">
                Lo que ve quien escanea la chapita de Rocco.
              </span>
            </span>
            <ChevronRight className="size-5 text-muted-foreground" />
          </Link>
        </nav>

        <p className="mt-8 text-center text-xs text-muted-foreground">
          Microchip ISO 11784/11785 · Clínica Veterinaria Animal House
        </p>
      </main>
    </div>
  );
}
