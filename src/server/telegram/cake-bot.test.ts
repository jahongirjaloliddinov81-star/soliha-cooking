/**
 * The bot side of the custom-cake chat, with Telegram and the database faked:
 * state is saved between messages, photos are downloaded and uploaded,
 * the request is created through the same RPC as the website, and errors keep
 * the customer's answers.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: (fn: () => unknown) => void fn() }));
vi.mock("@/server/notify/outbox", () => ({ processOutbox: vi.fn(async () => undefined) }));
const sent: { method: string; body: Record<string, unknown> }[] = [];
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
vi.mock("@/server/notify/telegram", () => ({
  telegram: vi.fn(async (method: string, body: Record<string, unknown>) => {
    sent.push({ method, body });
    return {};
  }),
  downloadTelegramFile: vi.fn(async (fileId: string) => (fileId === "BROKEN" ? null : { bytes: JPEG, path: `photos/${fileId}.jpg` })),
}));

const { runCake, loadCake } = await import("./cake-bot");
const BIZ = { id: "5c000000-0000-4000-8000-000000000001" };

/** Minimal in-memory stand-in for the supabase-js calls cake-bot makes. */
function fakeDb(opts: { settings?: Record<string, unknown>; rpcError?: string } = {}) {
  const conv = new Map<number, Record<string, unknown>>();
  const uploads: string[] = [];
  const rpcCalls: Record<string, unknown>[] = [];
  const settings = { custom_cakes_enabled: true, custom_cake_min_lead_hours: 24, delivery_enabled: false, ...opts.settings };
  const profiles: Record<string, { full_name: string; phone: string }> = { "user-1": { full_name: "Malika", phone: "+998901112233" } };

  function query(table: string) {
    const filters: Record<string, unknown> = {};
    const q = {
      select: () => q,
      eq: (col: string, v: unknown) => ((filters[col] = v), q),
      maybeSingle: async () => ({ data: resolve() }),
      single: async () => ({ data: resolve() }),
      upsert: async (row: Record<string, unknown>) => (conv.set(row.tg_user_id as number, row), { error: null }),
      delete: () => {
        const d = { eq: (col: string, v: unknown) => ((filters[col] = v), d), then: (ok: (v: unknown) => void) => (conv.delete(filters.tg_user_id as number), ok({ error: null })) };
        return d;
      },
    };
    function resolve() {
      if (table === "business_settings") return settings;
      if (table === "profiles") return profiles[filters.id as string] ?? null;
      if (table === "telegram_conversations") return conv.get(filters.tg_user_id as number) ?? null;
      return null;
    }
    return q;
  }
  const db = {
    from: query,
    rpc: async (fn: string, args: { p: Record<string, unknown> }) => {
      rpcCalls.push({ fn, ...args.p });
      return opts.rpcError
        ? { data: null, error: { message: opts.rpcError } }
        : { data: { request_id: "r1", request_number: "SC-K-00042", tracking_token: "tok-123" }, error: null };
    },
    storage: { from: () => ({ upload: async (path: string) => (uploads.push(path), { error: null }) }) },
  };
  return { db: db as never, conv, uploads, rpcCalls };
}

const account = (over: Record<string, unknown> = {}) =>
  ({ id: "a1", business_id: BIZ.id, tg_user_id: 777, chat_id: 777, user_id: null, language: "uz", notify_orders: true, notify_marketing: false, ...over }) as never;
const MENU = { keyboard: [[{ text: "menu" }]] };
const dayAhead = (days: number) => new Date(Date.now() + days * 864e5 + 5 * 3600e3).toISOString().slice(0, 10);
const lastText = () => String(sent.filter((s) => s.method === "sendMessage").at(-1)?.body.text ?? "");

beforeEach(() => {
  sent.length = 0;
  process.env.NEXT_PUBLIC_SITE_URL = "https://www.solihacooking.uz";
});

describe("bot custom-cake chat", () => {
  it("full chat: state persists between messages, photo uploaded, request created, menu restored", async () => {
    const f = fakeDb();
    const acc = account();
    const step = (input: Parameters<typeof runCake>[5]) => runCake(f.db, BIZ, acc, 777, MENU, input);

    expect(await step("start")).toBe(true);
    expect((await loadCake(f.db, BIZ, 777))?.step).toBe("type");
    for (const v of ["t:0", "f:0", `d:${dayAhead(3)}`, "h:12:00", "s:0", "i:none"]) expect(await step({ kind: "choice", value: v })).toBe(true);
    await step({ kind: "photo", fileId: "P1", size: 5000 });
    await step({ kind: "photo", fileId: "BROKEN", size: 5000 });
    await step({ kind: "choice", value: "p:done" });

    // unknown customer → asked for their contact with a contact keyboard
    const ask = sent.filter((s) => s.method === "sendMessage").at(-1)!;
    expect(JSON.stringify(ask.body.reply_markup)).toContain("request_contact");
    await step({ kind: "contact", phone: "998907654321", name: "Ali" });
    expect((await loadCake(f.db, BIZ, 777))?.step).toBe("confirm");
    await step({ kind: "choice", value: "ok" });

    expect(f.rpcCalls).toHaveLength(1);
    expect(f.rpcCalls[0]).toMatchObject({ fn: "create_custom_cake_request", business_id: BIZ.id, customer_phone: "+998907654321", customer_name: "Ali", fulfillment: "pickup" });
    // one good photo uploaded under the business folder; the broken one skipped without blocking
    expect(f.uploads).toHaveLength(1);
    expect(f.uploads[0]).toMatch(new RegExp(`^${BIZ.id}/telegram/[0-9a-f-]{36}\\.jpeg$`));
    expect((f.rpcCalls[0].images as unknown[]).length).toBe(1);

    expect(f.conv.size).toBe(0); // conversation cleared
    const confirm = sent.find((s) => String(s.body.text).includes("SC-K-00042"))!;
    expect(JSON.stringify(confirm.body.reply_markup)).toContain("/tg?to=%2Fcustom-cake%2Ftok-123");
    expect(sent.at(-1)!.body.reply_markup).toEqual(MENU);
  });

  it("a linked customer skips the phone question", async () => {
    const f = fakeDb();
    const acc = account({ user_id: "user-1" });
    await runCake(f.db, BIZ, acc, 777, MENU, "start");
    for (const v of ["t:0", "f:0", `d:${dayAhead(3)}`, "h:12:00", "s:0", "i:none", "p:done"]) await runCake(f.db, BIZ, acc, 777, MENU, { kind: "choice", value: v });
    expect((await loadCake(f.db, BIZ, 777))?.step).toBe("confirm");
    await runCake(f.db, BIZ, acc, 777, MENU, { kind: "choice", value: "ok" });
    expect(f.rpcCalls[0]).toMatchObject({ user_id: "user-1", customer_phone: "+998901112233", customer_name: "Malika" });
  });

  it("without an active chat, text is left to the normal bot menu", async () => {
    const f = fakeDb();
    expect(await runCake(f.db, BIZ, account(), 777, MENU, { kind: "text", text: "salom" })).toBe(false);
    expect(sent).toHaveLength(0);
  });

  it("cancel clears the chat and brings the menu back", async () => {
    const f = fakeDb();
    await runCake(f.db, BIZ, account(), 777, MENU, "start");
    await runCake(f.db, BIZ, account(), 777, MENU, { kind: "choice", value: "x" });
    expect(f.conv.size).toBe(0);
    expect(sent.at(-1)!.body.reply_markup).toEqual(MENU);
  });

  it("when custom cakes are switched off the bot says so and starts nothing", async () => {
    const f = fakeDb({ settings: { custom_cakes_enabled: false } });
    await runCake(f.db, BIZ, account({ language: "ru" }), 777, MENU, "start");
    expect(lastText()).toContain("временно не принимаются");
    expect(f.conv.size).toBe(0);
  });

  it("a database refusal keeps the answers and explains why", async () => {
    const f = fakeDb({ rpcError: "LEAD_TIME_TOO_SHORT" });
    const acc = account({ user_id: "user-1" });
    await runCake(f.db, BIZ, acc, 777, MENU, "start");
    for (const v of ["t:0", "f:0", `d:${dayAhead(3)}`, "h:12:00", "s:0", "i:none", "p:done", "ok"]) await runCake(f.db, BIZ, acc, 777, MENU, { kind: "choice", value: v });
    expect(lastText()).toContain("ulgurmaymiz");
    expect((await loadCake(f.db, BIZ, 777))?.data.cake_type).toBeTruthy();
  });
});
