"use client";

import { Clock, MapPin, Navigation, Phone } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn, formatPhone } from "@/lib/utils";

export type BranchView = { id: string; name: string; address: string; phone: string | null; hours: string | null; lat: number | null; lng: number | null; mapUrl: string | null };

/** Branch list on the left, the selected branch on an embedded map on the right. */
export function BranchMap({ branches }: { branches: BranchView[] }) {
  const t = useTranslations("locations");
  const [id, setId] = useState(branches[0]?.id);
  const sel = branches.find((b) => b.id === id) ?? branches[0];
  const embed = sel?.lat != null && sel?.lng != null ? `https://www.google.com/maps?q=${sel.lat},${sel.lng}&z=16&output=embed` : null;
  return (
    <div className="grid gap-4 lg:grid-cols-[24rem_1fr]">
      <ul className="space-y-3" aria-label={t("listLabel")}>
        {branches.map((b) => (
          <li key={b.id}>
            <button
              type="button"
              onClick={() => setId(b.id)}
              aria-pressed={b.id === sel?.id}
              className={cn("w-full rounded-[1.5rem] p-5 text-left transition-colors", b.id === sel?.id ? "bg-gold-500" : "bg-blush-50 hover:bg-gold-100")}
            >
              <p className="font-display text-lg font-black">{b.name}</p>
              <p className="mt-2 flex gap-2 text-sm"><MapPin className="mt-0.5 size-4 shrink-0" aria-hidden /> {b.address}</p>
              {b.hours && <p className="mt-1.5 flex gap-2 text-sm"><Clock className="mt-0.5 size-4 shrink-0" aria-hidden /> {b.hours}</p>}
              {b.phone && <p className="mt-1.5 flex gap-2 text-sm font-semibold"><Phone className="mt-0.5 size-4 shrink-0" aria-hidden /> {formatPhone(b.phone)}</p>}
            </button>
            {b.id === sel?.id && (
              <div className="mt-2 flex gap-2">
                {b.phone && <a href={`tel:${b.phone}`} className="pill h-10 flex-1 justify-center text-sm"><Phone className="size-4" aria-hidden /> {t("call")}</a>}
                {b.mapUrl && <a href={b.mapUrl} target="_blank" rel="noopener noreferrer" className="pill-ink h-10 flex-1 text-sm"><Navigation className="size-4" aria-hidden /> {t("route")}</a>}
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="min-h-[24rem] overflow-hidden rounded-[1.75rem] bg-beige">
        {embed ? (
          <iframe key={embed} title={sel?.name} src={embed} className="h-full min-h-[24rem] w-full lg:min-h-[34rem]" loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
        ) : (
          <div className="flex h-full min-h-[24rem] items-center justify-center text-chocolate-400">{t("noMap")}</div>
        )}
      </div>
    </div>
  );
}
