import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { SearchX } from "lucide-react";

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  console.error(error);
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-xl font-extrabold">No pudimos cargar esta pantalla</h1>
      <p className="text-sm text-muted-foreground">Revisá tu conexión y probá de nuevo.</p>
      <button
        className="btn-big bg-primary text-primary-foreground"
        onClick={() => {
          router.invalidate();
          reset();
        }}
      >
        Reintentar
      </button>
    </div>
  );
}

export function PetNotFound() {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <SearchX className="size-12 text-muted-foreground" />
      <h1 className="text-xl font-extrabold">No encontramos esta mascota</h1>
      <p className="text-sm text-muted-foreground">
        El código no corresponde a ninguna mascota registrada en AnimalLife.
      </p>
      <Link to="/" className="btn-big bg-primary text-primary-foreground">
        Ir al inicio
      </Link>
    </div>
  );
}
