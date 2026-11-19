/** Minimal typing of the official Telegram Mini App SDK (telegram-web-app.js). */
export type TelegramWebApp = {
  initData: string;
  ready(): void;
  expand(): void;
  setHeaderColor?(color: string): void;
  setBackgroundColor?(color: string): void;
  requestContact?(cb: (sent: boolean) => void): void;
  HapticFeedback?: { notificationOccurred(type: "success" | "warning" | "error"): void };
  MainButton: {
    setText(text: string): void; show(): void; hide(): void;
    onClick(cb: () => void): void; offClick(cb: () => void): void;
    setParams?(p: { color?: string; text_color?: string }): void;
  };
  BackButton: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
};

export const TELEGRAM_SDK_URL = "https://telegram.org/js/telegram-web-app.js";

export function getWebApp(): TelegramWebApp | null {
  if (typeof window === "undefined") return null;
  const wa = (window as unknown as { Telegram?: { WebApp?: TelegramWebApp } }).Telegram?.WebApp;
  return wa && wa.initData ? wa : null;
}
