"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ImageUploader } from "@/components/ui/image-uploader";
import { useRouter } from "@/i18n/navigation";
import { MAX_IMAGE_BYTES } from "@/lib/images";
import type { Receipt } from "@/lib/upload-client";
import { addGalleryImages } from "@/server/actions/admin/catalog";

export function GalleryUpload({ albums }: { albums: { id: string; title: string }[] }) {
  const t = useTranslations("a");
  const te = useTranslations("errors");
  const router = useRouter();
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [album, setAlbum] = useState("");
  const [key, setKey] = useState(0);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      <ImageUploader key={key} bucket="gallery" max={20} maxBytes={MAX_IMAGE_BYTES} accept="image/jpeg,image/png,image/webp,image/avif" onChange={setReceipts} label={t("uploadPhotos")} />
      <div className="flex flex-wrap items-center gap-2">
        <select value={album} onChange={(e) => setAlbum(e.target.value)} aria-label={t("album")} className="h-10 rounded-xl border border-border bg-white px-3 text-sm">
          <option value="">{t("noAlbum")}</option>
          {albums.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
        </select>
        <Button
          type="button"
          disabled={!receipts.length}
          loading={pending}
          onClick={() =>
            start(async () => {
              const r = await addGalleryImages(receipts, album || null);
              if (!r.ok) toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
              else { toast.success(t("saved")); setReceipts([]); setKey((k) => k + 1); router.refresh(); }
            })
          }
        >
          {t("attachPhotos", { n: receipts.length })}
        </Button>
      </div>
    </div>
  );
}
