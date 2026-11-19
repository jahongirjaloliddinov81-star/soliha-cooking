import { createHmac, timingSafeEqual } from "node:crypto";

export type WebAppUser = { id: number; first_name?: string; username?: string; language_code?: string };

/**
 * Verify Telegram Mini App init data (official algorithm):
 *   secret = HMAC_SHA256(key "WebAppData", bot token)
 *   hash   = HMAC_SHA256(key secret, "k=v" lines sorted by key, without "hash")
 * and reject data older than maxAgeSeconds (replay protection).
 * Returns the Telegram user, or null when the data is forged, stale or malformed.
 */
export function verifyWebAppInitData(initData: string, botToken: string, maxAgeSeconds = 86_400, now = Date.now()): WebAppUser | null {
  if (!initData || !botToken || initData.length > 4096) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash || !/^[a-f0-9]{64}$/.test(hash)) return null;
  params.delete("hash");
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  const expected = createHmac("sha256", secret).update(dataCheckString).digest("hex");
  if (!timingSafeEqual(Buffer.from(expected), Buffer.from(hash))) return null;

  const authDate = Number(params.get("auth_date"));
  if (!Number.isFinite(authDate) || authDate <= 0) return null;
  const age = now / 1000 - authDate;
  if (age > maxAgeSeconds || age < -300) return null;

  try {
    const user = JSON.parse(params.get("user") ?? "null") as WebAppUser | null;
    return user && Number.isSafeInteger(user.id) && user.id > 0 ? user : null;
  } catch {
    return null;
  }
}
