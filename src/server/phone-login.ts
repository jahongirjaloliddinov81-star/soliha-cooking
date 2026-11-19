import "server-only";
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/config/server-env";
import { formatPhone } from "@/lib/utils";
import { telegram } from "@/server/notify/telegram";

/**
 * Phone sign-in with one-time codes delivered in Telegram.
 *  1. Telegram Gateway (official "Verification Codes" chat, paid per code) — when TELEGRAM_GATEWAY_TOKEN is set.
 *  2. Our own bot — free. The first time, the person opens the bot and shares
 *     their own contact (Telegram guarantees the number belongs to that account);
 *     after that, codes arrive in the bot chat directly.
 */
export const CODE_TTL_MINUTES = 10;
export const MAX_ATTEMPTS = 5;

export const newToken = () => randomBytes(18).toString("base64url");
export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

export function hashCode(requestId: string, code: string) {
  return createHmac("sha256", serverEnv.supabaseSecretKey || "dev").update(`${requestId}:${code}`).digest("hex");
}

export function codeMatches(requestId: string, code: string, stored: string | null) {
  if (!stored || !/^\d{6}$/.test(code)) return false;
  const a = Buffer.from(hashCode(requestId, code));
  const b = Buffer.from(stored);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Telegram returns phone numbers with or without "+": normalise to E.164. */
export const contactPhone = (raw: string) => {
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 9 ? `+${digits}` : null;
};

let botUsername: string | null = null;
export async function getBotUsername() {
  if (botUsername) return botUsername;
  if (!serverEnv.telegramBotToken) return null;
  const me = await telegram<{ username: string }>("getMe", {}).catch(() => null);
  botUsername = me?.username ?? null;
  return botUsername;
}

export const telegramLoginConfigured = () => !!serverEnv.telegramBotToken || !!serverEnv.telegramGatewayToken;

export function codeMessage(code: string, phone: string) {
  return `🔐 <b>SOLIHA COOKING</b>\n\nKirish kodi / Код входа: <code>${code}</code>\n\n${formatPhone(phone)}\nKod ${CODE_TTL_MINUTES} daqiqa amal qiladi. Uni hech kimga bermang.\nКод действует ${CODE_TTL_MINUTES} минут. Никому его не сообщайте.`;
}

/** Send the code through our bot to an already-linked chat. */
export async function sendCodeByBot(chatId: number, code: string, phone: string) {
  await telegram("sendMessage", { chat_id: chatId, parse_mode: "HTML", text: codeMessage(code, phone), reply_markup: { remove_keyboard: true } });
}

/** Send the code through the official Telegram Gateway. Returns false if not possible (e.g. no Telegram on that number). */
export async function sendCodeByGateway(phone: string, code: string) {
  if (!serverEnv.telegramGatewayToken) return false;
  try {
    const res = await fetch("https://gatewayapi.telegram.org/sendVerificationMessage", {
      method: "POST",
      headers: { Authorization: `Bearer ${serverEnv.telegramGatewayToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ phone_number: phone, code, ttl: CODE_TTL_MINUTES * 60 }),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json().catch(() => null)) as { ok?: boolean } | null;
    return !!json?.ok;
  } catch {
    return false;
  }
}
