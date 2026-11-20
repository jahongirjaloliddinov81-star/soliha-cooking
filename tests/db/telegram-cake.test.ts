/**
 * Bot ↔ website integration: a custom-cake order taken in the Telegram chat
 * (pure conversation in cake-flow.ts) is fed to the SAME database function the
 * website form uses, and must then behave exactly like a website order:
 * visible on the public tracking page, in the customer's account, to staff,
 * and notify both sides.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { cakeRequestPayload, cakeStart, cakeStep, type CakeEnv, type CakeInput, type CakeResult, type CakeState } from "@/server/telegram/cake-flow";
import { addUser, asService, asUser, BIZ, createDb, expectError } from "./helpers";

const U = { owner: "00000000-0000-4000-8000-0000000000c1", customer: "00000000-0000-4000-8000-0000000000c2" };
type R = Record<string, unknown>;

let db: PGlite;
let as: ReturnType<typeof asUser>;
let svc: ReturnType<typeof asService>;

/** Tashkent calendar date `days` from now, YYYY-MM-DD */
const dayAhead = (days: number) => new Date(Date.now() + days * 864e5 + 5 * 3600e3).toISOString().slice(0, 10);

function converse(inputs: CakeInput[], env: CakeEnv): CakeResult {
  let r = cakeStart(env);
  for (const i of inputs) r = cakeStep(r.state as CakeState, i, env);
  return r;
}
const choice = (value: string): CakeInput => ({ kind: "choice", value });

async function create(payload: R) {
  return svc(async (tx) => (await tx.query<{ r: R }>(`select public.create_custom_cake_request($1::jsonb) r`, [payload])).rows[0].r);
}

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  svc = asService(db);
  await addUser(db, U.owner, "Owner Test");
  await addUser(db, U.customer, "Malika Test");
  await db.query(`insert into public.staff_members (business_id, user_id, role) values ($1,$2,'super_admin')`, [BIZ, U.owner]);
  // the owner's Telegram group that receives new-request alerts
  await db.query(`update public.business_settings set telegram_notifications_enabled = true where business_id = $1`, [BIZ]);
  await db.query(`insert into public.telegram_admin_chats (business_id, chat_id, label) values ($1, 111222333, 'Owner')`, [BIZ]);
});

describe("Telegram custom-cake order → website", () => {
  it("a chat order lands as a normal request: tracking page, account, staff alert, quote notification", async () => {
    const env: CakeEnv = { lang: "uz", now: new Date(), minLeadHours: 24, deliveryEnabled: false, known: { name: "Malika", phone: "+998901112233" } };
    const end = converse([
      choice("t:0"), choice("f:1"), choice(`d:${dayAhead(4)}`), choice("h:15:00"), choice("s:1"),
      { kind: "text", text: "Tug'ilgan kuning bilan!" },
      { kind: "photo", fileId: "F1", size: 1000 }, choice("p:done"), choice("ok"),
    ], env);
    expect(end.action).toBe("submit");

    const payload = cakeRequestPayload(end.state!.data, {
      businessId: BIZ, userId: U.customer, lang: "uz",
      images: [{ path: `${BIZ}/telegram/a.jpg`, mime: "image/jpeg", size: 1000 }],
    });
    const created = await create(payload);
    expect(String(created.request_number)).toMatch(/^SC-K-\d{5}$/);

    // public tracking page (/custom-cake/<token>) shows what was chosen in the chat
    const tracked = await as(null, async (tx) => (await tx.query<{ t: R }>(`select public.track_custom_cake($1) t`, [created.tracking_token])).rows[0].t);
    expect(tracked).toMatchObject({
      status: "new", fulfillment: "pickup", cake_type: payload.cake_type, flavor: payload.flavor,
      size: payload.size, inscription: "Tug'ilgan kuning bilan!", instructions: "Telegram bot orqali buyurtma",
    });
    expect(new Date(String(tracked.required_at)).toISOString()).toBe(new Date(`${dayAhead(4)}T15:00:00+05:00`).toISOString());

    // the customer sees it in their website account; the photo is attached
    const mine = await as(U.customer, (tx) => tx.query(`select id from public.custom_cake_requests where id = $1`, [created.request_id]));
    expect(mine.rows).toHaveLength(1);
    const imgs = await db.query(`select storage_path from public.custom_cake_images where request_id = $1`, [created.request_id]);
    expect(imgs.rows).toEqual([{ storage_path: `${BIZ}/telegram/a.jpg` }]);

    // staff get the Telegram alert through the outbox
    const alert = await db.query(`select 1 from public.notification_outbox where event = 'custom_cake.received' and recipient = '111222333'`);
    expect(alert.rows).toHaveLength(1);

    // staff quote in the admin panel → the customer is notified (site bell + bot)
    await as(U.owner, (tx) => tx.query(
      `update public.custom_cake_requests set status = 'quoted', quoted_price = 450000, quoted_at = now(), quoted_by = $2 where id = $1`,
      [created.request_id, U.owner]));
    const note = await db.query(`select 1 from public.notifications where user_id = $1 and event = 'custom_cake.quoted'`, [U.customer]);
    expect(note.rows).toHaveLength(1);
  });

  it("delivery answers from the chat are stored as a delivery request", async () => {
    await db.query(`update public.business_settings set delivery_enabled = true where business_id = $1`, [BIZ]);
    const env: CakeEnv = { lang: "ru", now: new Date(), minLeadHours: 24, deliveryEnabled: true, known: null };
    const end = converse([
      choice("t:1"), choice("f:0"), choice(`d:${dayAhead(5)}`), choice("h:12:00"), choice("s:0"), choice("i:none"), choice("p:done"),
      { kind: "contact", phone: "+998 90 765 43 21", name: "Иван" },
      choice("g:delivery"), { kind: "text", text: "Uchqo'rg'on, Navoiy ko'chasi 5" }, choice("ok"),
    ], env);
    expect(end.action).toBe("submit");
    const created = await create(cakeRequestPayload(end.state!.data, { businessId: BIZ, userId: null, lang: "ru", images: [] }));
    const row = await db.query<R>(`select fulfillment, address_line, customer_phone, locale from public.custom_cake_requests where id = $1`, [created.request_id]);
    expect(row.rows[0]).toMatchObject({ fulfillment: "delivery", address_line: "Uchqo'rg'on, Navoiy ko'chasi 5", customer_phone: "+998907654321", locale: "ru" });
    await db.query(`update public.business_settings set delivery_enabled = false where business_id = $1`, [BIZ]);
  });

  it("the database stays the final guard: lead time and disabled custom cakes", async () => {
    const env: CakeEnv = { lang: "uz", now: new Date(), minLeadHours: 24, deliveryEnabled: false, known: { name: "A", phone: "+998901112233" } };
    const end = converse([choice("t:0"), choice("f:0"), choice(`d:${dayAhead(2)}`), choice("h:12:00"), choice("s:0"), choice("i:none"), choice("p:done"), choice("ok")], env);
    const payload = cakeRequestPayload(end.state!.data, { businessId: BIZ, userId: null, lang: "uz", images: [] });

    // the admin raised the lead time while the customer was chatting
    await db.query(`update public.business_settings set custom_cake_min_lead_hours = 96 where business_id = $1`, [BIZ]);
    await expectError(create(payload), /LEAD_TIME_TOO_SHORT/);
    await db.query(`update public.business_settings set custom_cake_min_lead_hours = 24, custom_cakes_enabled = false where business_id = $1`, [BIZ]);
    await expectError(create(payload), /CUSTOM_CAKES_DISABLED/);
    await db.query(`update public.business_settings set custom_cakes_enabled = true where business_id = $1`, [BIZ]);
  });

  it("chat state is server-only: customers and guests cannot read or write it", async () => {
    await svc((tx) => tx.query(`insert into public.telegram_conversations (business_id, tg_user_id, flow, state) values ($1, 42, 'cake', '{}')`, [BIZ]));
    await expectError(as(null, (tx) => tx.query(`select * from public.telegram_conversations`)), /permission denied/);
    await expectError(as(U.customer, (tx) => tx.query(`select * from public.telegram_conversations`)), /permission denied/);
    await expectError(svc((tx) => tx.query(`insert into public.telegram_conversations (business_id, tg_user_id, flow, state) values ($1, 43, 'chat', '{}')`, [BIZ])));
  });
});
