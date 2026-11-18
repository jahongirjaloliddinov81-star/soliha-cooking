import { Slot } from "./slot";
import { cn } from "@/lib/utils";
import type { ButtonHTMLAttributes, ReactNode } from "react";

const base =
  "relative inline-flex items-center justify-center gap-2 overflow-hidden whitespace-nowrap font-semibold " +
  "transition-[transform,box-shadow,background-color,color,border-color] duration-300 ease-[var(--ease-luxe)] " +
  "active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 select-none " +
  // gold sheen sweeping across on hover (primary/gold only)
  "[&.sheen]:before:absolute [&.sheen]:before:inset-y-0 [&.sheen]:before:-left-1/2 [&.sheen]:before:w-1/3 " +
  "[&.sheen]:before:skew-x-[-20deg] [&.sheen]:before:bg-white/25 [&.sheen]:before:transition-transform " +
  "[&.sheen]:before:duration-700 [&.sheen]:hover:before:translate-x-[450%]";

const variants = {
  primary: "sheen bg-primary text-primary-foreground shadow-soft hover:bg-primary-hover hover:shadow-lift hover:-translate-y-0.5",
  gold: "sheen bg-gold-500 text-chocolate-900 shadow-gold hover:bg-gold-400 hover:-translate-y-0.5",
  outline: "border border-chocolate-900/15 bg-white/60 text-chocolate-900 hover:border-gold-500 hover:bg-white",
  ghost: "text-chocolate-900 hover:bg-chocolate-900/5",
  light: "border border-white/40 text-white hover:bg-white/10",
  danger: "bg-danger text-white hover:brightness-110",
} as const;

const sizes = {
  sm: "h-9 rounded-pill px-4 text-sm",
  md: "h-11 rounded-pill px-6 text-[0.95rem]",
  lg: "h-14 rounded-pill px-8 text-base",
  icon: "size-11 rounded-full",
} as const;

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  loading?: boolean;
  /** Render the child element (e.g. a Link) with button styles. */
  asChild?: boolean;
  children?: ReactNode;
};

export function buttonClasses(variant: keyof typeof variants = "primary", size: keyof typeof sizes = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

export function Button({ variant = "primary", size = "md", loading, asChild, className, children, disabled, ...props }: ButtonProps) {
  const classes = buttonClasses(variant, size, className);
  if (asChild) return <Slot className={classes}>{children}</Slot>;
  return (
    <button className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading && (
        <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />
      )}
      {children}
    </button>
  );
}
