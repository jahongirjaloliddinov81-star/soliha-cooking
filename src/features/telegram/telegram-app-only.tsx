import { cookies } from "next/headers";
import { TelegramBridge } from "./telegram-bridge";

/** Renders the Telegram bridge only when the page was opened from the Telegram Mini App. */
export async function TelegramBridgeIfApp() {
  const jar = await cookies();
  return jar.get("tg_app")?.value === "1" ? <TelegramBridge /> : null;
}
