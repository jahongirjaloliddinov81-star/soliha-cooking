/**
 * Custom-cake ordering inside the Telegram chat — a pure state machine.
 *
 *   type → flavor → date → time → size → inscription → photos → phone → (address) → confirm
 *
 * `cakeStep(state, input, env)` returns the next state, the reply to send and,
 * at the end, an action ("submit" / "cancel"). No network or database access
 * happens here, so the whole conversation is unit-tested (cake-flow.test.ts);
 * bot.ts only persists the state, sends the reply and runs the action.
 */
import uz from "../../../messages/uz.json";
import ru from "../../../messages/ru.json";

export type CakeLang = "uz" | "ru";
export type CakeStep = "type" | "flavor" | "date" | "time" | "size" | "inscription" | "photos" | "phone" | "address" | "confirm";
export type CakePhoto = { fileId: string; size: number };
export type CakeData = {
  cake_type?: string;
  flavor?: string;
  date?: string; // YYYY-MM-DD (Tashkent)
  time?: string; // HH:MM
  size?: string;
  inscription?: string | null;
  photos: CakePhoto[];
  name?: string;
  phone?: string;
  fulfillment?: "pickup" | "delivery";
  address?: string;
};
export type CakeState = { step: CakeStep; data: CakeData; other?: boolean };
export type CakeInput =
  | { kind: "text"; text: string }
  | { kind: "choice"; value: string }
  | { kind: "photo"; fileId: string; size: number }
  | { kind: "contact"; phone: string; name?: string };
export type Button = { text: string; data: string };
export type CakeReply = { text: string; buttons?: Button[][]; requestContact?: boolean; removeKeyboard?: boolean };
export type CakeEnv = {
  lang: CakeLang;
  /** "now" in Tashkent, e.g. new Date() — injected for tests */
  now: Date;
  minLeadHours: number;
  deliveryEnabled: boolean;
  /** known customer (linked account) — phone step is skipped */
  known?: { name: string; phone: string } | null;
};
export type CakeResult = { state: CakeState | null; reply: CakeReply; action?: "submit" | "cancel" };

export const MAX_PHOTOS = 6;
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const TIMES = ["10:00", "12:00", "14:00", "16:00", "18:00", "20:00"];
const SIZES = { uz: ["4–6 kishi", "8–10 kishi", "12–16 kishi", "20–30 kishi", "30+ kishi"], ru: ["4–6 чел.", "8–10 чел.", "12–16 чел.", "20–30 чел.", "30+ чел."] };

const opt = (lang: CakeLang, k: "types" | "flavors") => ((lang === "ru" ? ru : uz).customCake.options[k] as string).split("|");

const TXT = {
  uz: {
    intro: "🎨 <b>Maxsus tort buyurtmasi</b>\n\nBir necha savolga javob bering — 2 daqiqa. Har qadamda «❌ Bekor qilish» mumkin.",
    type: "1/8 · <b>Tort turi</b>ni tanlang:",
    flavor: "2/8 · <b>Ta'mi</b>ni tanlang:",
    date: (min: string) => `3/8 · <b>Qaysi kunga</b> kerak?\n<i>Eng erta: ${min}. Boshqa sana uchun KK.OO.YYYY ko'rinishida yozing (masalan 25.12.2026).</i>`,
    time: "4/8 · <b>Soat nechada</b> olasiz?",
    size: "5/8 · <b>Necha kishilik</b>?",
    inscription: "6/8 · Tortga <b>yozuv</b> kerakmi? Matnni yozing (masalan: <i>Tug'ilgan kuning bilan, Malika!</i>) yoki «Yozuvsiz»ni bosing.",
    photos: `7/8 · Namunaviy <b>rasmlar</b> yuboring (${MAX_PHOTOS} tagacha) yoki «O'tkazib yuborish»ni bosing.`,
    photoOk: (n: number) => `📷 Rasm qabul qilindi (${n}/${MAX_PHOTOS}). Yana yuborishingiz yoki «✅ Davom etish»ni bosishingiz mumkin.`,
    photoMax: `Ko'pi bilan ${MAX_PHOTOS} ta rasm. «✅ Davom etish»ni bosing.`,
    photoBig: "Rasm juda katta (10 MB gacha).",
    phone: "8/8 · Siz bilan bog'lanish uchun <b>telefon raqamingizni</b> yuboring — pastdagi «📱 Raqamni yuborish» tugmasini bosing yoki +998 90 123 45 67 ko'rinishida yozing.",
    fulfil: "Tortni qanday olasiz?",
    address: "🚚 Yetkazib berish <b>manzilini</b> yozing (ko'cha, uy, mo'ljal):",
    confirm: "📝 <b>Tekshiring:</b>",
    sent: "Yuborilmoqda…",
    cancelled: "❌ Bekor qilindi. Istalgan payt «🎨 Maxsus tort» orqali qaytadan boshlashingiz mumkin.",
    badDate: (min: string) => `Sana noto'g'ri yoki juda erta. Eng erta: ${min}. Masalan: 25.12.2026`,
    badPhone: "Raqam noto'g'ri. Masalan: +998 90 123 45 67",
    badText: "Iltimos, matn yozing yoki tugmalardan birini tanlang.",
    other: "✍️ Boshqa",
    otherAsk: "Qanday tort kerakligini qisqacha yozing:",
    skip: "⏭ O'tkazib yuborish",
    none: "Yozuvsiz",
    next: "✅ Davom etish",
    send: "✅ Yuborish",
    restart: "🔄 Boshidan",
    cancel: "❌ Bekor qilish",
    pickup: "🏪 Olib ketaman",
    delivery: "🚚 Yetkazib berish",
    shareContact: "📱 Raqamni yuborish",
    l: { type: "Turi", flavor: "Ta'mi", when: "Qachon", size: "Hajmi", inscription: "Yozuv", photos: "Rasmlar", contact: "Aloqa", fulfil: "Olish", note: "Narxni administrator ko'rib chiqib aytadi — bu hali to'lov emas." },
  },
  ru: {
    intro: "🎨 <b>Заказ торта на заказ</b>\n\nОтветьте на несколько вопросов — 2 минуты. На любом шаге можно нажать «❌ Отмена».",
    type: "1/8 · Выберите <b>вид торта</b>:",
    flavor: "2/8 · Выберите <b>вкус</b>:",
    date: (min: string) => `3/8 · <b>На какой день</b> нужен торт?\n<i>Самое раннее: ${min}. Другую дату напишите в виде ДД.ММ.ГГГГ (например 25.12.2026).</i>`,
    time: "4/8 · <b>Во сколько</b> заберёте?",
    size: "5/8 · <b>На сколько человек</b>?",
    inscription: "6/8 · Нужна <b>надпись</b> на торте? Напишите текст (например: <i>С днём рождения, Малика!</i>) или нажмите «Без надписи».",
    photos: `7/8 · Отправьте <b>фото-примеры</b> (до ${MAX_PHOTOS}) или нажмите «Пропустить».`,
    photoOk: (n: number) => `📷 Фото получено (${n}/${MAX_PHOTOS}). Можно отправить ещё или нажать «✅ Далее».`,
    photoMax: `Не больше ${MAX_PHOTOS} фото. Нажмите «✅ Далее».`,
    photoBig: "Фото слишком большое (до 10 МБ).",
    phone: "8/8 · Отправьте <b>номер телефона</b> для связи — кнопка «📱 Отправить номер» внизу или напишите в виде +998 90 123 45 67.",
    fulfil: "Как получите торт?",
    address: "🚚 Напишите <b>адрес доставки</b> (улица, дом, ориентир):",
    confirm: "📝 <b>Проверьте:</b>",
    sent: "Отправляем…",
    cancelled: "❌ Отменено. Начать заново можно в любой момент через «🎨 Торт на заказ».",
    badDate: (min: string) => `Неверная или слишком ранняя дата. Самое раннее: ${min}. Например: 25.12.2026`,
    badPhone: "Неверный номер. Например: +998 90 123 45 67",
    badText: "Пожалуйста, напишите текст или выберите кнопку.",
    other: "✍️ Другое",
    otherAsk: "Коротко опишите, какой торт нужен:",
    skip: "⏭ Пропустить",
    none: "Без надписи",
    next: "✅ Далее",
    send: "✅ Отправить",
    restart: "🔄 Заново",
    cancel: "❌ Отмена",
    pickup: "🏪 Заберу сам",
    delivery: "🚚 Доставка",
    shareContact: "📱 Отправить номер",
    l: { type: "Вид", flavor: "Вкус", when: "Когда", size: "Размер", inscription: "Надпись", photos: "Фото", contact: "Контакт", fulfil: "Получение", note: "Цену назовёт администратор — это ещё не оплата." },
  },
};
export const cakeTexts = (lang: CakeLang) => TXT[lang];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const cancelRow = (lang: CakeLang): Button[] => [{ text: TXT[lang].cancel, data: "cc:x" }];
const grid = (items: Button[], cols = 2): Button[][] => {
  const rows: Button[][] = [];
  for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));
  return rows;
};

/** Normalise an Uzbek phone number to +998XXXXXXXXX (or null). */
export function normPhone(v: string): string | null {
  const d = v.replace(/\D/g, "");
  if (/^998\d{9}$/.test(d)) return `+${d}`;
  if (/^\d{9}$/.test(d)) return `+998${d}`;
  return null;
}

const tashkent = (d: Date) => new Date(d.getTime() + 5 * 3600_000);
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const dmy = (s: string) => `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(0, 4)}`;

/** Earliest date (Tashkent) on which a cake can be ready, respecting the lead time. */
export function earliestDate(env: CakeEnv): string {
  const t = tashkent(new Date(env.now.getTime() + env.minLeadHours * 3600_000));
  // if the earliest moment is late in the day, the next morning is the first useful date
  if (t.getUTCHours() >= 20) t.setUTCDate(t.getUTCDate() + 1);
  return ymd(t);
}

/** The pickup moment as an ISO string with Tashkent offset. */
export const requiredAt = (d: CakeData) => `${d.date}T${d.time}:00+05:00`;

function validMoment(env: CakeEnv, date: string, time: string) {
  const at = new Date(`${date}T${time}:00+05:00`).getTime();
  return at >= env.now.getTime() + env.minLeadHours * 3600_000 && at <= env.now.getTime() + 180 * 864e5;
}

function ask(step: CakeStep, data: CakeData, env: CakeEnv, other = false): CakeResult {
  const t = TXT[env.lang];
  const state: CakeState = { step, data, ...(other ? { other } : {}) };
  switch (step) {
    case "type":
      if (other) return { state, reply: { text: t.otherAsk, buttons: [cancelRow(env.lang)] } };
      return { state, reply: { text: t.type, buttons: [...grid(opt(env.lang, "types").map((o, i) => ({ text: o, data: `cc:t:${i}` }))), [{ text: t.other, data: "cc:t:o" }], cancelRow(env.lang)] } };
    case "flavor":
      return { state, reply: { text: t.flavor, buttons: [...grid(opt(env.lang, "flavors").map((o, i) => ({ text: o, data: `cc:f:${i}` }))), cancelRow(env.lang)] } };
    case "date": {
      const first = earliestDate(env);
      const days: Button[] = [];
      const d = new Date(`${first}T00:00:00Z`);
      for (let i = 0; i < 6; i++) {
        const s = ymd(d);
        days.push({ text: dmy(s), data: `cc:d:${s}` });
        d.setUTCDate(d.getUTCDate() + 1);
      }
      return { state, reply: { text: t.date(dmy(first)), buttons: [...grid(days, 3), cancelRow(env.lang)] } };
    }
    case "time": {
      const times = TIMES.filter((h) => validMoment(env, data.date!, h));
      return { state, reply: { text: t.time, buttons: [...grid(times.map((h) => ({ text: h, data: `cc:h:${h}` })), 3), cancelRow(env.lang)] } };
    }
    case "size":
      return { state, reply: { text: t.size, buttons: [...grid(SIZES[env.lang].map((o, i) => ({ text: o, data: `cc:s:${i}` }))), cancelRow(env.lang)] } };
    case "inscription":
      return { state, reply: { text: t.inscription, buttons: [[{ text: t.none, data: "cc:i:none" }], cancelRow(env.lang)] } };
    case "photos":
      return { state, reply: { text: t.photos, buttons: [[{ text: data.photos.length ? t.next : t.skip, data: "cc:p:done" }], cancelRow(env.lang)] } };
    case "phone":
      return { state, reply: { text: t.phone, requestContact: true } };
    case "address":
      if (!data.fulfillment) {
        return { state, reply: { text: t.fulfil, buttons: [[{ text: t.pickup, data: "cc:g:pickup" }, { text: t.delivery, data: "cc:g:delivery" }], cancelRow(env.lang)] } };
      }
      return { state, reply: { text: t.address, buttons: [cancelRow(env.lang)] } };
    case "confirm":
      return { state, reply: { text: summary(data, env.lang), buttons: [[{ text: t.send, data: "cc:ok" }], [{ text: t.restart, data: "cc:r" }, { text: t.cancel, data: "cc:x" }]] } };
  }
}

/** Human-readable summary (HTML-escaped). */
export function summary(d: CakeData, lang: CakeLang): string {
  const t = TXT[lang];
  const lines = [
    t.confirm,
    "",
    `🎂 ${t.l.type}: <b>${esc(d.cake_type ?? "—")}</b>`,
    `🍓 ${t.l.flavor}: ${esc(d.flavor ?? "—")}`,
    `📅 ${t.l.when}: <b>${d.date ? dmy(d.date) : "—"} ${d.time ?? ""}</b>`,
    `👥 ${t.l.size}: ${esc(d.size ?? "—")}`,
    `✍️ ${t.l.inscription}: ${d.inscription ? `<i>${esc(d.inscription)}</i>` : t.none}`,
    `📷 ${t.l.photos}: ${d.photos.length}`,
    `📞 ${t.l.contact}: ${esc(d.name ?? "")} ${esc(d.phone ?? "")}`,
    `🚩 ${t.l.fulfil}: ${d.fulfillment === "delivery" ? `${t.delivery} — ${esc(d.address ?? "")}` : t.pickup}`,
    "",
    `<i>${t.l.note}</i>`,
  ];
  return lines.join("\n");
}

/** Start (or restart) the conversation. */
export function cakeStart(env: CakeEnv): CakeResult {
  const r = ask("type", { photos: [] }, env);
  return { ...r, reply: { ...r.reply, text: `${TXT[env.lang].intro}\n\n${r.reply.text}` } };
}

/** What comes after the photos: phone (unless known), then pickup/delivery (if delivery exists), then confirm. */
function afterPhotos(data: CakeData, env: CakeEnv): CakeResult {
  if (!data.phone) {
    if (env.known) return afterPhotos({ ...data, name: env.known.name, phone: env.known.phone }, env);
    return ask("phone", data, env);
  }
  if (!data.fulfillment) {
    if (!env.deliveryEnabled) return ask("confirm", { ...data, fulfillment: "pickup" }, env);
    return ask("address", data, env);
  }
  return ask("confirm", data, env);
}

/** Advance the conversation by one input. */
export function cakeStep(state: CakeState, input: CakeInput, env: CakeEnv): CakeResult {
  const t = TXT[env.lang];
  const d = state.data;
  const choice = input.kind === "choice" ? input.value : null;
  const text = input.kind === "text" ? input.text.trim() : null;
  const retry = (msg: string): CakeResult => {
    const r = ask(state.step, d, env, state.other);
    return { ...r, reply: { ...r.reply, text: `${msg}\n\n${r.reply.text}` } };
  };

  if (choice === "x") return { state: null, reply: { text: t.cancelled, removeKeyboard: true }, action: "cancel" };
  if (choice === "r") return cakeStart(env);

  switch (state.step) {
    case "type": {
      if (state.other) {
        if (!text || text.length < 2) return retry(t.badText);
        return ask("flavor", { ...d, cake_type: text.slice(0, 120) }, env);
      }
      if (choice === "t:o") return ask("type", d, env, true);
      const i = choice?.startsWith("t:") ? Number(choice.slice(2)) : NaN;
      const o = opt(env.lang, "types")[i];
      if (o) return ask("flavor", { ...d, cake_type: o }, env);
      if (text && text.length >= 2) return ask("flavor", { ...d, cake_type: text.slice(0, 120) }, env);
      return retry(t.badText);
    }
    case "flavor": {
      const i = choice?.startsWith("f:") ? Number(choice.slice(2)) : NaN;
      const o = opt(env.lang, "flavors")[i] ?? (text && text.length >= 2 ? text.slice(0, 120) : undefined);
      if (!o) return retry(t.badText);
      return ask("date", { ...d, flavor: o }, env);
    }
    case "date": {
      let date: string | null = null;
      if (choice?.startsWith("d:")) date = choice.slice(2);
      else if (text) {
        const m = /^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?$/.exec(text);
        if (m) {
          const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : tashkent(env.now).getUTCFullYear();
          const iso = `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
          if (!Number.isNaN(Date.parse(`${iso}T00:00:00Z`)) && new Date(`${iso}T00:00:00Z`).getUTCDate() === Number(m[1])) date = iso;
        }
      }
      const first = earliestDate(env);
      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < first || !TIMES.some((h) => validMoment(env, date!, h))) {
        return retry(t.badDate(dmy(first)));
      }
      return ask("time", { ...d, date }, env);
    }
    case "time": {
      const h = choice?.startsWith("h:") ? choice.slice(2) : text && /^\d{1,2}:\d{2}$/.test(text) ? text.padStart(5, "0") : null;
      if (!h || !validMoment(env, d.date!, h)) return retry(t.badText);
      return ask("size", { ...d, time: h }, env);
    }
    case "size": {
      const i = choice?.startsWith("s:") ? Number(choice.slice(2)) : NaN;
      const o = SIZES[env.lang][i] ?? (text && text.length >= 1 ? text.slice(0, 120) : undefined);
      if (!o) return retry(t.badText);
      return ask("inscription", { ...d, size: o }, env);
    }
    case "inscription": {
      if (choice === "i:none") return ask("photos", { ...d, inscription: null }, env);
      if (!text) return retry(t.badText);
      return ask("photos", { ...d, inscription: text.slice(0, 200) }, env);
    }
    case "photos": {
      if (input.kind === "photo") {
        if (d.photos.length >= MAX_PHOTOS) return { state, reply: { text: t.photoMax, buttons: [[{ text: t.next, data: "cc:p:done" }]] } };
        if (input.size > MAX_PHOTO_BYTES) return { state, reply: { text: t.photoBig, buttons: [[{ text: t.next, data: "cc:p:done" }]] } };
        const photos = [...d.photos, { fileId: input.fileId, size: input.size }];
        return { state: { step: "photos", data: { ...d, photos } }, reply: { text: t.photoOk(photos.length), buttons: [[{ text: t.next, data: "cc:p:done" }], cancelRow(env.lang)] } };
      }
      if (choice === "p:done") return afterPhotos(d, env);
      return retry(t.badText);
    }
    case "phone": {
      const raw = input.kind === "contact" ? input.phone : text;
      const phone = raw ? normPhone(raw) : null;
      if (!phone) return { ...ask("phone", d, env), reply: { text: `${t.badPhone}\n\n${t.phone}`, requestContact: true } };
      const name = (input.kind === "contact" ? input.name : undefined) ?? d.name ?? "Telegram";
      const r = afterPhotos({ ...d, phone, name: name.slice(0, 120) }, env);
      return { ...r, reply: { ...r.reply, removeKeyboard: true } };
    }
    case "address": {
      if (!d.fulfillment) {
        if (choice === "g:pickup") return ask("confirm", { ...d, fulfillment: "pickup" }, env);
        if (choice === "g:delivery") return ask("address", { ...d, fulfillment: "delivery" }, env);
        return retry(t.badText);
      }
      if (!text || text.length < 5) return retry(t.badText);
      return ask("confirm", { ...d, address: text.slice(0, 300) }, env);
    }
    case "confirm": {
      if (choice === "ok") return { state, reply: { text: t.sent }, action: "submit" };
      return retry(t.badText);
    }
  }
}

export type CakeImage = { path: string; mime: string; size: number };

/**
 * Payload for public.create_custom_cake_request — the same database function
 * the website form uses, so a bot order looks exactly like a website order.
 */
export function cakeRequestPayload(
  d: CakeData,
  ctx: { businessId: string; userId: string | null; lang: CakeLang; images: CakeImage[] },
) {
  const delivery = d.fulfillment === "delivery";
  return {
    business_id: ctx.businessId,
    user_id: ctx.userId,
    locale: ctx.lang,
    customer_name: d.name,
    customer_phone: d.phone,
    cake_type: d.cake_type,
    flavor: d.flavor,
    size: d.size,
    inscription: d.inscription ?? null,
    required_at: requiredAt(d),
    fulfillment: delivery ? "delivery" : "pickup",
    address_line: delivery ? (d.address ?? null) : null,
    instructions: ctx.lang === "ru" ? "Заказ через Telegram-бот" : "Telegram bot orqali buyurtma",
    images: ctx.images,
  };
}
