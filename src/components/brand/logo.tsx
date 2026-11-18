import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * SOLIHA COOKING logo.
 * Uses the official logo file when it is configured (Admin → Settings → Logo,
 * or public/brand/logo.png). Until then, shows a plain typographic wordmark —
 * NOT a new brand identity, just the business name.
 */
export function Logo({
  src,
  tone = "dark",
  className,
  priority,
}: {
  src?: string | null;
  tone?: "dark" | "light";
  className?: string;
  priority?: boolean;
}) {
  if (src) {
    return (
      <Image
        src={src}
        alt="SOLIHA COOKING"
        width={180}
        height={64}
        priority={priority}
        className={cn("h-12 w-auto object-contain", className)}
      />
    );
  }
  return (
    <span
      className={cn(
        "inline-flex flex-col leading-none",
        tone === "light" ? "text-white" : "text-chocolate-900",
        className,
      )}
      aria-label="SOLIHA COOKING"
    >
      <span className="font-display text-2xl font-semibold tracking-[0.18em]">SOLIHA</span>
      <span className="mt-0.5 text-[0.6rem] font-bold tracking-[0.55em] text-gold-500">COOKING</span>
    </span>
  );
}
