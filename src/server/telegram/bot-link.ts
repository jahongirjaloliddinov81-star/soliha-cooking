import "server-only";
import QRCode from "qrcode";
import { getBotUsername } from "@/server/phone-login";

/** Public t.me link of our bot (null when the bot is not configured). Never blocks a page for long. */
export async function botLink(): Promise<string | null> {
  const username = await Promise.race([getBotUsername().catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
  return username ? `https://t.me/${username}` : null;
}

/** QR code (inline SVG markup) for a URL — generated on the server, no external service. */
export async function qrSvg(url: string, dark = "#1a1a1a", light = "#ffffff00"): Promise<string> {
  return QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark, light } });
}
