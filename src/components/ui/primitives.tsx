import { cn } from "@/lib/utils";
import type { HTMLAttributes, InputHTMLAttributes, LabelHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";

export function Container({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8", className)} {...props} />;
}

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("rounded-[var(--radius-card)] border border-border bg-surface shadow-soft", className)}
      {...props}
    />
  );
}

const badgeTones = {
  neutral: "bg-chocolate-900/5 text-chocolate-700",
  gold: "bg-gold-100 text-gold-800",
  burgundy: "bg-burgundy-50 text-burgundy-700",
  success: "bg-emerald-50 text-emerald-800",
  warning: "bg-amber-50 text-amber-800",
  danger: "bg-red-50 text-red-700",
  info: "bg-sky-50 text-sky-800",
} as const;

export function Badge({
  tone = "neutral",
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: keyof typeof badgeTones }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-pill px-2.5 py-0.5 text-xs font-semibold", badgeTones[tone], className)}
      {...props}
    />
  );
}

/** Section title block: small gold eyebrow, serif heading, optional lead text. */
export function SectionHeading({
  eyebrow,
  title,
  lead,
  align = "center",
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  align?: "center" | "left";
  className?: string;
}) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      {eyebrow && (
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-gold-700">{eyebrow}</p>
      )}
      <h2 className="font-display text-3xl font-black leading-[1.12] tracking-tight sm:text-[2.75rem]">{title}</h2>
      {lead && <p className="mt-4 text-base leading-relaxed text-muted sm:text-lg">{lead}</p>}
    </div>
  );
}

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("mb-1.5 block text-sm font-semibold text-chocolate-800", className)} {...props} />;
}

const fieldBase =
  "w-full rounded-xl border border-border bg-white px-4 text-[0.95rem] text-chocolate-900 placeholder:text-chocolate-300 " +
  "transition-colors focus:border-gold-500 focus:outline-none focus:ring-4 focus:ring-gold-500/15 " +
  "aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger/10 disabled:bg-cream";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(fieldBase, "h-12", className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(fieldBase, "min-h-28 py-3", className)} {...props} />;
}

export function FieldError({ id, children }: { id?: string; children?: ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-sm text-danger">
      {children}
    </p>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-xl", className)} aria-hidden />;
}

/** Two-tone headline text: ink + gold (the brand's signature heading style). */
export function TwoTone({ a, b, gold = "b" }: { a: ReactNode; b?: ReactNode; gold?: "a" | "b" }) {
  return (
    <>
      <span className={gold === "a" ? "tone-gold" : undefined}>{a}</span>
      {b != null && <> <span className={gold === "b" ? "tone-gold" : undefined}>{b}</span></>}
    </>
  );
}
