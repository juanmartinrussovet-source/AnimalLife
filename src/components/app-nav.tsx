import { Link } from "@tanstack/react-router";
import { Flame, HeartHandshake, Home, Stethoscope } from "lucide-react";

type AppSection = "home" | "vet" | "tutor" | "perdidos";

const navClass = (active: boolean) =>
  active
    ? "inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow-xs transition"
    : "inline-flex items-center gap-1.5 rounded-full border bg-card px-3.5 py-2 text-xs font-semibold text-foreground shadow-xs transition hover:border-primary";

export function AppNav({ active }: { active: AppSection }) {
  return (
    <nav
      aria-label="Navegación principal"
      className="flex flex-wrap items-center gap-2"
    >
      <Link to="/" className={navClass(active === "home")}>
        <Home className="size-3.5" />
        <span>Inicio</span>
      </Link>
      <Link to="/vet" className={navClass(active === "vet")}>
        <Stethoscope className="size-3.5" />
        <span>Veterinario</span>
      </Link>
      <Link to="/tutor" className={navClass(active === "tutor")}>
        <HeartHandshake className="size-3.5" />
        <span>Tutor</span>
      </Link>
      <Link to="/perdidos" className={navClass(active === "perdidos")}>
        <Flame className="size-3.5" />
        <span>Muro perdidos</span>
      </Link>
    </nav>
  );
}
