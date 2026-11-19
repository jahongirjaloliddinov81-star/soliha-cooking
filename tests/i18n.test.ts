import { describe, expect, it } from "vitest";
import ru from "../messages/ru.json";
import uz from "../messages/uz.json";

function keys(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === "object" ? keys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

function placeholders(s: string) {
  // ICU arguments only ("{name}" or "{count, plural, ...}"), not plural branch text.
  return [...new Set([...s.matchAll(/\{\s*([A-Za-z_]\w*)\s*(?=[,}])/g)].map((m) => m[1]))].filter((n) => /^[a-z]/.test(n)).sort();
}

describe("translations", () => {
  const uzKeys = keys(uz);
  const ruKeys = keys(ru);

  it("Russian has every Uzbek key and no extras", () => {
    expect(ruKeys.filter((k) => !uzKeys.includes(k))).toEqual([]);
    expect(uzKeys.filter((k) => !ruKeys.includes(k))).toEqual([]);
  });

  it("no empty strings", () => {
    const get = (o: unknown, path: string) => path.split(".").reduce((a, k) => (a as Record<string, unknown>)[k], o) as string;
    for (const k of uzKeys) {
      expect(get(uz, k).trim(), `uz.${k}`).not.toBe("");
      expect(get(ru, k).trim(), `ru.${k}`).not.toBe("");
    }
  });

  it("placeholders match between languages", () => {
    const get = (o: unknown, path: string) => path.split(".").reduce((a, k) => (a as Record<string, unknown>)[k], o) as string;
    for (const k of uzKeys) expect(placeholders(get(ru, k)), k).toEqual(placeholders(get(uz, k)));
  });
});
