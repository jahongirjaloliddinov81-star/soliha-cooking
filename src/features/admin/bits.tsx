import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl font-semibold sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Table({ head, children, empty, emptyText }: { head: ReactNode[]; children: ReactNode; empty?: boolean; emptyText?: string }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-white shadow-soft">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-border bg-ivory text-xs uppercase tracking-wide text-muted">
          <tr>{head.map((h, i) => <th key={i} scope="col" className="px-4 py-3 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-border">
          {empty ? (
            <tr><td colSpan={head.length} className="px-4 py-10 text-center text-muted">{emptyText}</td></tr>
          ) : children}
        </tbody>
      </table>
    </div>
  );
}

export const Td = ({ children, className }: { children?: ReactNode; className?: string }) => <td className={cn("px-4 py-3 align-top", className)}>{children}</td>;

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "warn" | "ok" }) {
  return (
    <div className="rounded-2xl border border-border bg-white p-4 shadow-soft">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className={cn("mt-1 text-2xl font-semibold tabular-nums", tone === "warn" && "text-burgundy-600")}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** Plain GET filter bar: works without JavaScript, keeps state in the URL. */
export function FilterBar({ children, resetHref, applyLabel, resetLabel }: { children: ReactNode; resetHref: string; applyLabel: string; resetLabel: string }) {
  return (
    <form method="get" className="mb-4 flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-white p-4 shadow-soft">
      {children}
      <button type="submit" className="h-10 rounded-xl bg-chocolate-900 px-4 text-sm font-semibold text-white hover:bg-chocolate-800">{applyLabel}</button>
      <Link href={resetHref as never} className="h-10 rounded-xl px-3 text-sm leading-10 text-muted hover:text-chocolate-900">{resetLabel}</Link>
    </form>
  );
}

export function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1 text-xs font-semibold text-muted">
      {label}
      {children}
    </label>
  );
}

export const fieldCls = "h-10 rounded-xl border border-border bg-white px-3 text-sm text-chocolate-900 focus:border-gold-400 focus:outline-none focus:ring-2 focus:ring-gold-200";

export function Pager({ page, hasNext, base, prevLabel, nextLabel }: { page: number; hasNext: boolean; base: string; prevLabel: string; nextLabel: string }) {
  const href = (p: number) => `${base}${base.includes("?") ? "&" : "?"}page=${p}`;
  if (page <= 1 && !hasNext) return null;
  return (
    <nav className="mt-4 flex justify-between text-sm" aria-label="pagination">
      {page > 1 ? <Link href={href(page - 1) as never} className="rounded-lg px-3 py-2 hover:bg-white">← {prevLabel}</Link> : <span />}
      {hasNext && <Link href={href(page + 1) as never} className="rounded-lg px-3 py-2 hover:bg-white">{nextLabel} →</Link>}
    </nav>
  );
}

/** Build a query string from the current filters (empty values dropped). */
export function qs(params: Record<string, string | undefined>) {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
  return s ? `?${s}` : "";
}

export function DemoTag({ show, label }: { show?: boolean; label: string }) {
  if (!show) return null;
  return <span className="ml-1 rounded bg-gold-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-gold-800">{label}</span>;
}
