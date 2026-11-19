import "server-only";
import { serverEnv } from "@/config/server-env";

/**
 * SMS provider adapter (optional). Nothing is sent and nothing is marked
 * "sent" unless a provider is configured AND confirms the message.
 *
 *   SMS_PROVIDER=eskiz
 *   SMS_API_KEY=<email>:<password>      (Eskiz.uz account)
 *   SMS_SENDER=4546                      (optional, Eskiz default sender)
 *
 * Other providers can be added by implementing `SmsProvider`.
 */
export interface SmsProvider {
  send(phone: string, text: string): Promise<{ id: string }>;
}

class EskizProvider implements SmsProvider {
  private token: { value: string; at: number } | null = null;
  constructor(private email: string, private password: string, private sender: string) {}

  private async auth() {
    if (this.token && Date.now() - this.token.at < 20 * 24 * 3600e3) return this.token.value;
    const form = new FormData();
    form.set("email", this.email);
    form.set("password", this.password);
    const res = await fetch("https://notify.eskiz.uz/api/auth/login", { method: "POST", body: form, signal: AbortSignal.timeout(10_000) });
    const json = (await res.json().catch(() => ({}))) as { data?: { token?: string }; message?: string };
    if (!res.ok || !json.data?.token) throw new Error(`Eskiz auth failed: ${json.message ?? res.status}`);
    this.token = { value: json.data.token, at: Date.now() };
    return json.data.token;
  }

  async send(phone: string, text: string) {
    const token = await this.auth();
    const form = new FormData();
    form.set("mobile_phone", phone.replace(/\D/g, ""));
    form.set("message", text);
    form.set("from", this.sender);
    const res = await fetch("https://notify.eskiz.uz/api/message/sms/send", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json().catch(() => ({}))) as { id?: string; status?: string; message?: string };
    if (!res.ok || !json.id) throw new Error(`Eskiz send failed: ${json.message ?? res.status}`);
    return { id: String(json.id) };
  }
}

let cached: SmsProvider | null | undefined;
export function smsProvider(): SmsProvider | null {
  if (cached !== undefined) return cached;
  const [email, password] = serverEnv.smsApiKey.split(":");
  cached =
    serverEnv.smsProvider === "eskiz" && email && password
      ? new EskizProvider(email, password, process.env.SMS_SENDER || "4546")
      : null;
  return cached;
}
