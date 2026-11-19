import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/config/server-env";

/** Signed receipt for a verified upload so forms can't submit arbitrary paths. */
export type UploadReceipt = { bucket: string; path: string; mime: string; size: number; sig: string };

function hmac(data: string) {
  return createHmac("sha256", serverEnv.supabaseSecretKey || "dev").update(data).digest("hex");
}

export function signReceipt(r: Omit<UploadReceipt, "sig">): UploadReceipt {
  return { ...r, sig: hmac(`${r.bucket}|${r.path}|${r.mime}|${r.size}`) };
}

export function verifyReceipt(r: UploadReceipt): boolean {
  if (!r || typeof r.sig !== "string") return false;
  const want = hmac(`${r.bucket}|${r.path}|${r.mime}|${r.size}`);
  return want.length === r.sig.length && timingSafeEqual(Buffer.from(want), Buffer.from(r.sig));
}
