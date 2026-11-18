import { describe, expect, it } from "vitest";
import { can, staffHome } from "./auth/permissions";
import { formatMoney, tr } from "./i18n/text";
import { formatPhone, normalizeUzPhone } from "./utils";

describe("permissions", () => {
  it("kitchen staff cannot open the admin dashboard or manage products", () => {
    expect(can(["kitchen"], "dashboard.view")).toBe(false);
    expect(can(["kitchen"], "catalog.manage")).toBe(false);
    expect(can(["kitchen"], "kitchen.updateStatus")).toBe(true);
  });
  it("only super admins manage staff", () => {
    expect(can(["admin"], "staff.manage")).toBe(false);
    expect(can(["super_admin"], "staff.manage")).toBe(true);
  });
  it("sends each role to the right home", () => {
    expect(staffHome(["order_manager"])).toBe("/admin");
    expect(staffHome(["kitchen"])).toBe("/kitchen");
    expect(staffHome(["delivery"])).toBe("/courier");
    expect(staffHome([])).toBeNull();
  });
});

describe("i18n helpers", () => {
  it("falls back to Uzbek when Russian is missing", () => {
    expect(tr({ uz: "Tort" }, "ru")).toBe("Tort");
    expect(tr({ uz: "Tort", ru: "Торт" }, "ru")).toBe("Торт");
  });
  it("formats UZS", () => {
    expect(formatMoney(450000, "uz")).toBe("450 000 so'm");
    expect(formatMoney(450000, "ru")).toBe("450 000 сум");
  });
});

describe("phone numbers", () => {
  it("normalises Uzbek numbers", () => {
    expect(normalizeUzPhone("95 777 70 33")).toBe("+998957777033");
    expect(normalizeUzPhone("+998 (94) 150-03-33")).toBe("+998941500333");
    expect(normalizeUzPhone("12345")).toBeNull();
    expect(formatPhone("+998957777033")).toBe("+998 95 777 70 33");
  });
});
