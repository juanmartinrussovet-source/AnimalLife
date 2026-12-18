import { PawPrint } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";

export function PetPhoto({
  url,
  name,
  className = "",
  priority = false,
}: {
  url: string | null;
  name: string;
  className?: string;
  priority?: boolean;
}) {
  if (!url) {
    return (
      <div
        role="img"
        aria-label={`${name} todavía no tiene foto`}
        className={`flex items-center justify-center bg-primary-soft text-primary ${className}`}
      >
        <PawPrint className="size-2/5" />
      </div>
    );
  }
  return (
    <img
      src={url}
      alt={`Foto de ${name}`}
      width={800}
      height={800}
      {...(priority
        ? { fetchPriority: "high" as const }
        : { loading: "lazy" as const, decoding: "async" as const })}
      className={`bg-muted object-cover ${className}`}
    />
  );
}

/** The site's address is only known in the browser, so the link is built after load. */
export function usePublicLink(slug: string): string | null {
  const [origin, setOrigin] = useState<string | null>(null);
  useEffect(() => setOrigin(window.location.origin), []);
  return origin ? `${origin}/p/${slug}` : null;
}

export function PetQr({ link, size = 168 }: { link: string | null; size?: number }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-xl border bg-white p-2"
      style={{ width: size + 16, height: size + 16 }}
    >
      {link ? (
        <QRCodeSVG
          value={link}
          size={size}
          level="M"
          role="img"
          aria-label="Código QR de la mascota"
        />
      ) : null}
    </div>
  );
}

export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-muted px-3 py-2.5">
      <dt className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="mt-0.5 text-[15px] font-bold break-words">{value || "—"}</dd>
    </div>
  );
}

export function formatMicrochip(chip: string): string {
  return chip.replace(/(\d{3})(?=\d)/g, "$1 ");
}
