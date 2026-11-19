import { cn } from "@/lib/utils";
import { qrSvg } from "@/server/telegram/bot-link";

/** QR code that opens our Telegram bot. Server component. */
export async function BotQr({ url, className, dark }: { url: string; className?: string; dark?: string }) {
  const svg = await qrSvg(url, dark);
  return <div className={cn("aspect-square [&_svg]:size-full", className)} role="img" aria-label={url} dangerouslySetInnerHTML={{ __html: svg }} />;
}
