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
    // The official logo is a round badge: always shown as a circle with a soft gold ring.
    return (
      <Image
        src={src}
        alt="SOLIHA COOKING"
        width={128}
        height={128}
        priority={priority}
        className={cn("size-12 rounded-full object-cover shadow-[0_2px_10px_-2px_rgb(185_156_92/0.55)] ring-2 ring-gold-200/80", className)}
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
