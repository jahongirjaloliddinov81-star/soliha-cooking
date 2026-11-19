"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { ImageUploader } from "@/components/ui/image-uploader";
import { imageUrl, MAX_IMAGE_BYTES, type PublicBucket } from "@/lib/images";

/**
 * Single image for a form: shows the current picture, lets the admin upload a
 * replacement (validated server-side) or remove it. Submits the storage path
 * (or the full public URL when `asUrl`) in a hidden input.
 */
export function ImageField({ name, bucket, value, label, asUrl }: { name: string; bucket: PublicBucket; value?: string | null; label: string; asUrl?: boolean }) {
  const t = useTranslations("a");
  const [path, setPath] = useState<string>(value ?? "");
  const preview = path ? (/^https?:/.test(path) ? path : imageUrl(path, bucket)) : null;
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{label}</p>
      <input type="hidden" name={name} value={path} />
      {preview && (
        <div className="flex items-center gap-3">
          <img src={preview} alt="" className="h-20 w-28 rounded-lg border border-border object-cover" />
          <button type="button" onClick={() => setPath("")} className="text-sm text-burgundy-700 hover:underline">{t("removeImage")}</button>
        </div>
      )}
      <ImageUploader
        bucket={bucket}
        max={1}
        maxBytes={bucket === "brand" ? 4 * 1024 * 1024 : MAX_IMAGE_BYTES}
        accept="image/jpeg,image/png,image/webp,image/avif"
        onChange={(r) => r[0] && setPath(asUrl ? (imageUrl(r[0].path, bucket) ?? r[0].path) : r[0].path)}
      />
    </div>
  );
}
