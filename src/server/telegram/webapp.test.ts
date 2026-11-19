import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyWebAppInitData } from "./webapp";

const TOKEN = "123456:TEST-token";

function sign(fields: Record<string, string>, token = TOKEN) {
  const check = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const hash = createHmac("sha256", secret).update(check).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

const now = Date.UTC(2026, 10, 19, 12, 0, 0);
const fresh = String(Math.floor(now / 1000) - 60);
const user = JSON.stringify({ id: 777, first_name: "Ali", language_code: "uz" });

describe("Telegram Mini App init data", () => {
  it("accepts correctly signed, fresh data", () => {
    expect(verifyWebAppInitData(sign({ auth_date: fresh, query_id: "AAE", user }), TOKEN, 86_400, now)?.id).toBe(777);
  });
  it("rejects a forged user (signature mismatch)", () => {
    const data = sign({ auth_date: fresh, user }).replace("777", "778");
    expect(verifyWebAppInitData(data, TOKEN, 86_400, now)).toBeNull();
  });
  it("rejects data signed with another bot's token", () => {
    expect(verifyWebAppInitData(sign({ auth_date: fresh, user }, "999:other"), TOKEN, 86_400, now)).toBeNull();
  });
  it("rejects stale data (replay)", () => {
    const old = String(Math.floor(now / 1000) - 2 * 86_400);
    expect(verifyWebAppInitData(sign({ auth_date: old, user }), TOKEN, 86_400, now)).toBeNull();
  });
  it("rejects missing hash and garbage", () => {
    expect(verifyWebAppInitData(`auth_date=${fresh}&user=${encodeURIComponent(user)}`, TOKEN, 86_400, now)).toBeNull();
    expect(verifyWebAppInitData("", TOKEN)).toBeNull();
  });
});
