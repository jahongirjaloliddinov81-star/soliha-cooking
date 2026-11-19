import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/guards";
import { can, type Capability } from "@/lib/auth/permissions";
import { ALLOWED_IMAGE_TYPES, CAKE_REFERENCE_TYPES, MAX_IMAGE_BYTES, MAX_REFERENCE_BYTES, sniffImageType } from "@/lib/images";
import { createAdminClient } from "@/lib/supabase/admin";
import { getBusiness } from "@/server/business";
import { rateLimit } from "@/server/request";
import { signReceipt } from "@/server/uploads";

export const dynamic = "force-dynamic";

/**
 * Two-step secure upload:
 *  1. POST { action: "sign", bucket, type, size }  → short-lived signed upload URL
 *     (the browser uploads straight to Storage, so large photos and progress bars work)
 *  2. POST { action: "verify", bucket, path }      → server reads the file's first bytes,
 *     checks the REAL type and size, deletes it if invalid, returns a signed receipt.
 */
const BUCKETS = {
  "custom-cake-references": { cap: null, types: CAKE_REFERENCE_TYPES as readonly string[], max: MAX_REFERENCE_BYTES },
  "product-images": { cap: "catalog.manage", types: ALLOWED_IMAGE_TYPES as readonly string[], max: MAX_IMAGE_BYTES },
  gallery: { cap: "gallery.manage", types: ALLOWED_IMAGE_TYPES as readonly string[], max: MAX_IMAGE_BYTES },
  brand: { cap: "settings.manage", types: [...ALLOWED_IMAGE_TYPES] as readonly string[], max: 4 * 1024 * 1024 },
} as const satisfies Record<string, { cap: Capability | null; types: readonly string[]; max: number }>;
type Bucket = keyof typeof BUCKETS;

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif", "image/heic": "heic", "image/heif": "heic" };

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("sign"), bucket: z.enum(Object.keys(BUCKETS) as [Bucket, ...Bucket[]]), type: z.string(), size: z.number().int().positive() }),
  z.object({ action: z.literal("verify"), bucket: z.enum(Object.keys(BUCKETS) as [Bucket, ...Bucket[]]), path: z.string().max(300) }),
]);

export async function POST(req: NextRequest) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "VALIDATION" }, { status: 400 });
  const business = await getBusiness();
  if (!business) return NextResponse.json({ error: "GENERIC" }, { status: 500 });
  const cfg = BUCKETS[parsed.data.bucket];

  if (cfg.cap) {
    const user = await getSessionUser();
    if (!user || !can(user.roles, cfg.cap)) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  } else if (!(await rateLimit("upload", 30, 3600))) {
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  }

  const storage = createAdminClient().storage.from(parsed.data.bucket);

  if (parsed.data.action === "sign") {
    const { type, size } = parsed.data;
    if (!cfg.types.includes(type) || size > cfg.max) return NextResponse.json({ error: "INVALID_FILE" }, { status: 400 });
    const folder = parsed.data.bucket === "custom-cake-references" ? "incoming" : "uploads";
    const path = `${business.id}/${folder}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${EXT[type] ?? "img"}`;
    const { data, error } = await storage.createSignedUploadUrl(path);
    if (error || !data) return NextResponse.json({ error: "UPLOAD_FAILED" }, { status: 500 });
    return NextResponse.json({ signedUrl: data.signedUrl, path });
  }

  // verify
  const { path } = parsed.data;
  if (!path.startsWith(`${business.id}/`) || path.includes("..")) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const { data: blob, error } = await storage.download(path);
  if (error || !blob) return NextResponse.json({ error: "UPLOAD_FAILED" }, { status: 400 });
  const head = new Uint8Array(await blob.slice(0, 32).arrayBuffer());
  let mime = sniffImageType(head);
  if (mime === "image/heic" && !cfg.types.includes("image/heic")) mime = null;
  if (!mime || !cfg.types.includes(mime) || blob.size > cfg.max) {
    await storage.remove([path]);
    return NextResponse.json({ error: "INVALID_FILE" }, { status: 400 });
  }
  return NextResponse.json({ receipt: signReceipt({ bucket: parsed.data.bucket, path, mime, size: blob.size }) });
}
