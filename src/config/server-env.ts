import "server-only";

/** Server-only secrets. Importing this file from client code fails the build. */
export const serverEnv = {
  supabaseSecretKey: process.env.SUPABASE_SECRET_KEY ?? "",
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN ?? "",
  telegramWebhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET ?? "",
  /** Optional: official Telegram Gateway (gateway.telegram.org) for login codes without opening the bot. */
  telegramGatewayToken: process.env.TELEGRAM_GATEWAY_TOKEN ?? "",
  cronSecret: process.env.CRON_SECRET ?? "",
  smsProvider: process.env.SMS_PROVIDER ?? "",
  smsApiKey: process.env.SMS_API_KEY ?? "",
} as const;
