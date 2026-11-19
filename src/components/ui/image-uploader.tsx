"use client";

import { ImagePlus, Loader2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { uploadImage, type Receipt } from "@/lib/upload-client";
import { cn } from "@/lib/utils";

type Item = { id: string; preview: string; progress: number; receipt?: Receipt; error?: string };

/** Multi-image picker with preview, remove, upload progress and validation. */
export function ImageUploader({
  bucket,
  max = 6,
  maxBytes,
  accept = "image/jpeg,image/png,image/webp",
  onChange,
  label,
}: {
  bucket: "custom-cake-references" | "product-images" | "gallery" | "brand";
  max?: number;
  maxBytes: number;
  accept?: string;
  onChange: (receipts: Receipt[]) => void;
  label?: string;
}) {
  const t = useTranslations("upload");
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);

  function emit(next: Item[]) {
    setItems(next);
    onChange(next.filter((i) => i.receipt).map((i) => i.receipt!));
  }

  function pick(files: FileList | null) {
    if (!files) return;
    const room = max - items.length;
    const chosen = [...files].slice(0, room);
    const created: Item[] = chosen.map((f) => ({
      id: crypto.randomUUID(),
      preview: URL.createObjectURL(f),
      progress: 0,
      error: !accept.split(",").includes(f.type) ? t("badType") : f.size > maxBytes ? t("tooBig", { mb: Math.round(maxBytes / 1048576) }) : undefined,
    }));
    let current = [...items, ...created];
    setItems(current);
    chosen.forEach((file, k) => {
      const it = created[k];
      if (it.error) return;
      uploadImage(file, bucket, (p) => {
        current = current.map((x) => (x.id === it.id ? { ...x, progress: p } : x));
        setItems(current);
      })
        .then((receipt) => {
          current = current.map((x) => (x.id === it.id ? { ...x, receipt, progress: 100 } : x));
          emit(current);
        })
        .catch((e: Error) => {
          current = current.map((x) => (x.id === it.id ? { ...x, error: e.message === "INVALID_FILE" ? t("badType") : t("failed") } : x));
          setItems(current);
        });
    });
    if (input.current) input.current.value = "";
  }

  return (
    <div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {items.map((i) => (
          <div key={i.id} className={cn("relative aspect-square overflow-hidden rounded-2xl border bg-cream", i.error ? "border-danger" : "border-border")}>
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
            <img src={i.preview} alt="" className={cn("h-full w-full object-cover", !i.receipt && "opacity-60")} />
            {!i.receipt && !i.error && (
              <div className="absolute inset-x-2 bottom-2">
                <div className="h-1.5 overflow-hidden rounded-full bg-white/70"><div className="h-full bg-burgundy-600 transition-all" style={{ width: `${i.progress}%` }} /></div>
                <p className="mt-1 flex items-center gap-1 text-[0.65rem] font-semibold text-chocolate-800"><Loader2 className="size-3 animate-spin" aria-hidden />{i.progress}%</p>
              </div>
            )}
            {i.error && <p className="absolute inset-x-1 bottom-1 rounded bg-white/90 p-1 text-[0.65rem] font-semibold text-danger">{i.error}</p>}
            <button
              type="button"
              onClick={() => emit(items.filter((x) => x.id !== i.id))}
              className="absolute right-1.5 top-1.5 inline-flex size-7 items-center justify-center rounded-full bg-white/90 shadow-soft hover:bg-white"
              aria-label={t("remove")}
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        ))}
        {items.length < max && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="flex aspect-square flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-gold-300 bg-white text-sm font-semibold text-chocolate-600 transition-colors hover:border-gold-500 hover:bg-cream"
          >
            <ImagePlus className="size-7 text-gold-600" aria-hidden />
            {label ?? t("add")}
          </button>
        )}
      </div>
      <input ref={input} type="file" accept={accept} multiple={max > 1} className="sr-only" onChange={(e) => pick(e.target.files)} aria-label={label ?? t("add")} />
      <p className="mt-2 text-xs text-muted">{t("hint", { max, mb: Math.round(maxBytes / 1048576) })}</p>
    </div>
  );
}
