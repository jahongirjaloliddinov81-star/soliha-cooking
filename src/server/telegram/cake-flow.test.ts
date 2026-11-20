import { describe, expect, it } from "vitest";
import { cakeStart, cakeStep, earliestDate, MAX_PHOTOS, normPhone, requiredAt, summary, type CakeEnv, type CakeInput, type CakeResult, type CakeState } from "./cake-flow";

// 2026-11-20 09:00 in Tashkent
const NOW = new Date("2026-11-20T04:00:00Z");
const env = (over: Partial<CakeEnv> = {}): CakeEnv => ({ lang: "uz", now: NOW, minLeadHours: 24, deliveryEnabled: false, known: null, ...over });
const choice = (value: string): CakeInput => ({ kind: "choice", value });
const text = (t: string): CakeInput => ({ kind: "text", text: t });

/** Run inputs from the start and return every result. */
function run(inputs: CakeInput[], e = env()) {
  let r: CakeResult = cakeStart(e);
  const all = [r];
  for (const i of inputs) {
    r = cakeStep(r.state as CakeState, i, e);
    all.push(r);
  }
  return all;
}
const buttons = (r: CakeResult) => (r.reply.buttons ?? []).flat().map((b) => b.data);

describe("telegram custom-cake conversation", () => {
  it("walks the happy path and ends with a submit action and full data", () => {
    const all = run([
      choice("t:3"), // Bento tort
      choice("f:1"), // Shokolad
      choice("d:2026-11-22"),
      choice("h:14:00"),
      choice("s:1"),
      text("Tug'ilgan kuning bilan, Malika!"),
      { kind: "photo", fileId: "AAA", size: 200_000 },
      choice("p:done"),
      { kind: "contact", phone: "998901234567", name: "Ali" },
      choice("ok"),
    ]);
    const last = all.at(-1)!;
    expect(last.action).toBe("submit");
    const d = last.state!.data;
    expect(d).toMatchObject({ cake_type: "Bento tort", flavor: "Shokolad", date: "2026-11-22", time: "14:00", size: "8–10 kishi", inscription: "Tug'ilgan kuning bilan, Malika!", phone: "+998901234567", name: "Ali", fulfillment: "pickup" });
    expect(d.photos).toHaveLength(1);
    expect(requiredAt(d)).toBe("2026-11-22T14:00:00+05:00");
    // every step offers a cancel button until the end
    for (const r of all.slice(0, -2)) if (!r.reply.requestContact) expect(buttons(r)).toContain("cc:x");
  });

  it("respects the lead time: earliest date and no too-early dates or times", () => {
    expect(earliestDate(env())).toBe("2026-11-21");
    const all = run([choice("t:0"), choice("f:0")]);
    const dateStep = all.at(-1)!;
    expect(buttons(dateStep)[0]).toBe("cc:d:2026-11-21");
    // today is rejected
    const tooEarly = cakeStep(dateStep.state!, choice("d:2026-11-20"), env());
    expect(tooEarly.state!.step).toBe("date");
    // the first day only offers times after the lead time (tomorrow 09:00 → 10:00 onwards)
    const timeStep = cakeStep(dateStep.state!, choice("d:2026-11-21"), env());
    expect(buttons(timeStep).filter((b) => b.startsWith("cc:h:"))[0]).toBe("cc:h:10:00");
  });

  it("accepts a typed date (DD.MM.YYYY) and rejects nonsense", () => {
    const at = run([choice("t:0"), choice("f:0")]).at(-1)!;
    expect(cakeStep(at.state!, text("25.12.2026"), env()).state!.data.date).toBe("2026-12-25");
    expect(cakeStep(at.state!, text("31.02.2026"), env()).state!.step).toBe("date");
    expect(cakeStep(at.state!, text("hello"), env()).state!.step).toBe("date");
  });

  it("'other' cake type asks for free text", () => {
    const all = run([choice("t:o"), text("Mashina shaklidagi tort")]);
    expect(all.at(-1)!.state!).toMatchObject({ step: "flavor", data: { cake_type: "Mashina shaklidagi tort" } });
  });

  it("limits photos and skips the phone step for a linked customer", () => {
    const e = env({ known: { name: "Malika", phone: "+998901112233" } });
    let r = run([choice("t:0"), choice("f:0"), choice("d:2026-11-25"), choice("h:12:00"), choice("s:0"), choice("i:none")], e).at(-1)!;
    for (let i = 0; i < MAX_PHOTOS + 1; i++) r = cakeStep(r.state!, { kind: "photo", fileId: `F${i}`, size: 1000 }, e);
    expect(r.state!.data.photos).toHaveLength(MAX_PHOTOS);
    expect(cakeStep(r.state!, { kind: "photo", fileId: "big", size: 50_000_000 }, e).state!.data.photos).toHaveLength(MAX_PHOTOS);
    const confirm = cakeStep(r.state!, choice("p:done"), e);
    expect(confirm.state!.step).toBe("confirm");
    expect(confirm.state!.data).toMatchObject({ phone: "+998901112233", name: "Malika", inscription: null });
  });

  it("asks pickup/delivery and an address when delivery is enabled", () => {
    const e = env({ deliveryEnabled: true, known: { name: "Ali", phone: "+998901234567" } });
    const all = run([choice("t:0"), choice("f:0"), choice("d:2026-11-25"), choice("h:12:00"), choice("s:0"), choice("i:none"), choice("p:done"), choice("g:delivery"), text("Navoiy ko'chasi 12, maktab yonida")], e);
    expect(all.at(-1)!.state!).toMatchObject({ step: "confirm", data: { fulfillment: "delivery", address: "Navoiy ko'chasi 12, maktab yonida" } });
  });

  it("rejects a bad phone, cancels and restarts", () => {
    const at = run([choice("t:0"), choice("f:0"), choice("d:2026-11-25"), choice("h:12:00"), choice("s:0"), choice("i:none"), choice("p:done")]).at(-1)!;
    expect(at.state!.step).toBe("phone");
    expect(cakeStep(at.state!, text("12345"), env()).state!.step).toBe("phone");
    expect(cakeStep(at.state!, text("90 123 45 67"), env()).state!.data.phone).toBe("+998901234567");
    const cancelled = cakeStep(at.state!, choice("x"), env());
    expect(cancelled).toMatchObject({ state: null, action: "cancel" });
    expect(cakeStep(at.state!, choice("r"), env()).state).toMatchObject({ step: "type", data: { photos: [] } });
  });

  it("escapes user text in the summary and speaks Russian", () => {
    const html = summary({ photos: [], cake_type: "<b>x</b>", inscription: "a & b", date: "2026-11-25", time: "12:00" }, "ru");
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(html).toContain("a &amp; b");
    expect(html).toContain("Проверьте");
    expect(cakeStart(env({ lang: "ru" })).reply.text).toContain("Заказ торта");
  });

  it("normalises phone numbers", () => {
    expect(normPhone("+998 (90) 123-45-67")).toBe("+998901234567");
    expect(normPhone("901234567")).toBe("+998901234567");
    expect(normPhone("+7 999 123 45 67")).toBeNull();
  });
});
