"use client";

import { motion } from "framer-motion";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

/** Visual progress indicator for an order / custom cake lifecycle. */
export function StatusTimeline({
  steps,
  current,
  cancelled,
  times,
  cancelledLabel,
}: {
  steps: { key: string; label: string }[];
  current: string;
  cancelled?: boolean;
  times: Record<string, string>;
  cancelledLabel?: string;
}) {
  const idx = Math.max(0, steps.findIndex((s) => s.key === current));
  return (
    <div>
      {cancelled && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl bg-red-50 p-4 text-danger" role="status">
          <X className="size-5" aria-hidden /> <span className="font-semibold">{cancelledLabel}</span>
        </div>
      )}
      <ol className="relative space-y-0">
        {steps.map((s, i) => {
          const done = !cancelled && i < idx;
          const now = !cancelled && i === idx;
          return (
            <li key={s.key} className="relative flex gap-4 pb-8 last:pb-0">
              {i < steps.length - 1 && (
                <span aria-hidden className="absolute left-[1.05rem] top-9 h-[calc(100%-2.25rem)] w-0.5 overflow-hidden bg-border">
                  <motion.span className="block w-full bg-success" initial={{ height: 0 }} animate={{ height: done ? "100%" : 0 }} transition={{ duration: 0.6, delay: i * 0.08 }} />
                </span>
              )}
              <span
                className={cn(
                  "relative z-10 inline-flex size-9 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold",
                  done ? "border-success bg-success text-white" : now ? "border-burgundy-600 bg-burgundy-600 text-white" : "border-border bg-white text-muted",
                )}
              >
                {done ? <Check className="size-4" aria-hidden /> : i + 1}
                {now && <span className="absolute inset-0 animate-ping rounded-full bg-burgundy-600/30" aria-hidden />}
              </span>
              <div className="pt-1.5">
                <p className={cn("font-semibold", !done && !now && "text-muted")} aria-current={now ? "step" : undefined}>{s.label}</p>
                {times[s.key] && <p className="text-xs text-muted">{times[s.key]}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
