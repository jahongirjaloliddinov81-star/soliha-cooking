"use client";

/** Short axis labels: 1.2M, 350k. (Defined here because functions cannot be passed from server pages to client components.) */
const compact = (v: number) => (v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}k` : String(Math.round(v)));

import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Lightweight SVG charts for the dashboard (no chart library).
 * One series per chart → one hue (burgundy), no legend; recessive grid;
 * per-mark hover/focus tooltip; every chart has a table view.
 */
const SERIES = "#8f2c48"; // burgundy-500
const SERIES_HOVER = "#b04f6c";

type Point = { label: string; value: number; display: string };

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

export function ColumnChart({
  title,
  points,
  tableLabels,
  emptyText,
}: {
  title: string;
  points: Point[];
  tableLabels: { label: string; value: string; show: string };
  emptyText: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = 220;
  const pad = { l: 56, r: 8, t: 12, b: 28 };
  const max = niceMax(Math.max(0, ...points.map((p) => p.value)));
  const n = points.length || 1;
  const bw = (W - pad.l - pad.r) / n;
  const barW = Math.max(2, Math.min(28, bw - 2)); // 2px surface gap between bars
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const empty = points.every((p) => p.value === 0);
  const every = Math.ceil(n / 8);

  return (
    <figure className="relative">
      <figcaption className="mb-3 text-sm font-semibold text-chocolate-800">{title}</figcaption>
      {empty ? (
        <div className="flex h-[220px] items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted">{emptyText}</div>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={title}>
            {[0, 0.5, 1].map((f) => (
              <g key={f}>
                <line x1={pad.l} x2={W - pad.r} y1={y(max * f)} y2={y(max * f)} stroke="#ece3d6" strokeWidth={1} />
                <text x={pad.l - 8} y={y(max * f)} dy="0.32em" textAnchor="end" className="fill-chocolate-400 text-[11px]">{compact(max * f)}</text>
              </g>
            ))}
            {points.map((p, i) => {
              const x = pad.l + i * bw + (bw - barW) / 2;
              const top = y(p.value);
              const h = Math.max(0, H - pad.b - top);
              const r = Math.min(4, barW / 2, h);
              return (
                <g key={i} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} role="listitem" aria-label={`${p.label}: ${p.display}`} className="outline-none">
                  {/* hit target larger than the mark */}
                  <rect x={pad.l + i * bw} y={pad.t} width={bw} height={H - pad.t - pad.b} fill="transparent" />
                  {h > 0 && (
                    <path
                      d={`M${x},${H - pad.b} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${H - pad.b} Z`}
                      fill={hover === i ? SERIES_HOVER : SERIES}
                    />
                  )}
                  {i % every === 0 && (
                    <text x={x + barW / 2} y={H - 8} textAnchor="middle" className="fill-chocolate-400 text-[11px]">{p.label}</text>
                  )}
                </g>
              );
            })}
            <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="#cfc0bb" strokeWidth={1} />
          </svg>
          {hover != null && points[hover] && (
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-lg bg-chocolate-900 px-2.5 py-1.5 text-xs text-white shadow-lift"
              style={{ left: `${((pad.l + hover * bw + bw / 2) / W) * 100}%`, top: `${(y(points[hover].value) / H) * 100}%` }}
            >
              <p className="font-semibold">{points[hover].display}</p>
              <p className="text-chocolate-200">{points[hover].label}</p>
            </div>
          )}
        </div>
      )}
      <DataTable points={points} labels={tableLabels} />
    </figure>
  );
}

/** Ranked horizontal bars with direct value labels (best sellers, revenue by category). */
export function BarList({ title, rows, emptyText, tableLabels }: { title: string; rows: Point[]; emptyText: string; tableLabels: { label: string; value: string; show: string } }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const [hover, setHover] = useState<number | null>(null);
  return (
    <figure>
      <figcaption className="mb-3 text-sm font-semibold text-chocolate-800">{title}</figcaption>
      {rows.length === 0 ? (
        <div className="flex h-32 items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted">{emptyText}</div>
      ) : (
        <ul className="space-y-2.5">
          {rows.map((r, i) => (
            <li key={i} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
              <div className="mb-1 flex justify-between gap-3 text-sm">
                <span className="truncate text-chocolate-700">{r.label}</span>
                <span className="font-semibold text-chocolate-900">{r.display}</span>
              </div>
              <div className="h-2.5 rounded-full bg-cream">
                <div className="h-full rounded-full transition-colors" style={{ width: `${(r.value / max) * 100}%`, background: hover === i ? SERIES_HOVER : SERIES }} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <DataTable points={rows} labels={tableLabels} />
    </figure>
  );
}

function DataTable({ points, labels }: { points: Point[]; labels: { label: string; value: string; show: string } }) {
  if (!points.length) return null;
  return (
    <details className="mt-3 text-xs">
      <summary className="cursor-pointer font-semibold text-muted hover:text-chocolate-800">{labels.show}</summary>
      <table className={cn("mt-2 w-full text-left")}>
        <thead><tr className="border-b border-border text-muted"><th className="py-1 font-semibold">{labels.label}</th><th className="py-1 text-right font-semibold">{labels.value}</th></tr></thead>
        <tbody>
          {points.map((p, i) => (
            <tr key={i} className="border-b border-border/50"><td className="py-1">{p.label}</td><td className="py-1 text-right">{p.display}</td></tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
