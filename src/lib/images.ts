import { publicEnv } from "@/config/env";

export type PublicBucket = "product-images" | "gallery" | "brand";

/**
 * Turn a stored image path into a URL.
 * - Full URLs (demo photos) are returned as-is.
 * - Storage paths ("<business>/<file>.webp") become Supabase public URLs.
 */
export function imageUrl(path: string | null | undefined, bucket: PublicBucket = "product-images"): string | null {
  if (!path) return null;
  if (/^https?:\/\//.test(path) || path.startsWith("/")) return path;
  return `${publicEnv.supabaseUrl}/storage/v1/object/public/${bucket}/${path}`;
}

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;
export const CAKE_REFERENCE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"] as const;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_REFERENCE_BYTES = 10 * 1024 * 1024;

/** Verify the real file type from its first bytes (do not trust the browser's mime). */
export function sniffImageType(bytes: Uint8Array): string | null {
  const b = bytes;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50)
    return "image/webp";
  const ftyp = String.fromCharCode(...b.slice(4, 12));
  if (ftyp.startsWith("ftyp")) {
    const brand = ftyp.slice(4);
    if (brand.startsWith("avif") || brand.startsWith("avis")) return "image/avif";
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1"].some((x) => brand.startsWith(x))) return "image/heic";
  }
  return null;
}
