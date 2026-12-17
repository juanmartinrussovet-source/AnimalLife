import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

export function PawMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <rect width="512" height="512" rx="112" className="fill-primary" />
      <g className="fill-primary-foreground">
        <ellipse cx="150" cy="232" rx="42" ry="54" transform="rotate(-18 150 232)" />
        <ellipse cx="218" cy="158" rx="44" ry="58" transform="rotate(-6 218 158)" />
        <ellipse cx="294" cy="158" rx="44" ry="58" transform="rotate(6 294 158)" />
        <ellipse cx="362" cy="232" rx="42" ry="54" transform="rotate(18 362 232)" />
        <path d="M256 250c-58 0-112 62-112 116 0 36 26 54 56 54 22 0 36-10 56-10s34 10 56 10c30 0 56-18 56-54 0-54-54-116-112-116z" />
      </g>
    </svg>
  );
}

export function Brand({ small = false }: { small?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <PawMark className={small ? "size-8 shrink-0" : "size-11 shrink-0"} />
      <div className="min-w-0 leading-tight">
        <p className={`truncate font-extrabold tracking-tight ${small ? "text-base" : "text-xl"}`}>
          AnimalLife
        </p>
        <p className="truncate text-[11px] font-medium text-muted-foreground">
          by Clínica Veterinaria Animal House
        </p>
      </div>
    </div>
  );
}

/** Top bar of the vet and tutor panels. */
export function PanelHeader({
  title,
  back,
}: {
  title: string;
  back?: { to: "/" | "/vet"; label: string };
}) {
  return (
    <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto grid max-w-md grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
        <div className="flex min-w-0 items-center gap-1">
          {back ? (
            <Link
              to={back.to}
              aria-label={back.label}
              className="-ml-2 flex size-10 shrink-0 items-center justify-center rounded-full text-primary-deep hover:bg-accent"
            >
              <ChevronLeft className="size-6" />
            </Link>
          ) : null}
          <Brand small />
        </div>
        <span className="shrink-0 rounded-full bg-primary-soft px-3 py-1 text-xs font-bold text-primary-deep">
          {title}
        </span>
      </div>
    </header>
  );
}

export function Page({ children, withBar = false }: { children: ReactNode; withBar?: boolean }) {
  return (
    <main className={`mx-auto max-w-md px-4 pt-4 ${withBar ? "pb-36" : "pb-10"}`}>{children}</main>
  );
}

/** Buttons pinned to the bottom of the screen, reachable with the thumb. */
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-md flex-col gap-2 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {children}
      </div>
    </div>
  );
}
