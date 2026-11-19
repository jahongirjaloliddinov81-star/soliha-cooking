"use client";

export type Receipt = { bucket: string; path: string; mime: string; size: number; sig: string };

/** Upload one image with progress (browser → signed URL → server verification). */
export async function uploadImage(
  file: File,
  bucket: "custom-cake-references" | "product-images" | "gallery" | "brand",
  onProgress: (pct: number) => void,
): Promise<Receipt> {
  const sign = await fetch("/api/uploads", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "sign", bucket, type: file.type, size: file.size }),
  });
  const s = (await sign.json()) as { signedUrl?: string; path?: string; error?: string };
  if (!sign.ok || !s.signedUrl || !s.path) throw new Error(s.error ?? "UPLOAD_FAILED");

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", s.signedUrl!);
    xhr.setRequestHeader("content-type", file.type);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 95));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("UPLOAD_FAILED")));
    xhr.onerror = () => reject(new Error("UPLOAD_FAILED"));
    xhr.send(file);
  });

  const verify = await fetch("/api/uploads", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "verify", bucket, path: s.path }),
  });
  const v = (await verify.json()) as { receipt?: Receipt; error?: string };
  if (!verify.ok || !v.receipt) throw new Error(v.error ?? "UPLOAD_FAILED");
  onProgress(100);
  return v.receipt;
}
