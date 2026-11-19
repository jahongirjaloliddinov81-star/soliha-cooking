/**
 * Database business errors are raised with stable keys (see migration 0900).
 * This maps them to translation keys in messages/<locale>.json → "errors.*".
 */
export const businessErrorKeys = [
  "ORDERING_DISABLED", "DELIVERY_DISABLED", "PICKUP_DISABLED", "PAYMENT_METHOD_UNAVAILABLE",
  "INVALID_SCHEDULE", "CART_EMPTY", "CART_TOO_LARGE", "INVALID_QUANTITY", "ITEM_UNAVAILABLE",
  "VARIANT_REQUIRED", "OUT_OF_STOCK", "CUSTOMER_BLOCKED", "DISCOUNT_INVALID", "DISCOUNT_MIN_ORDER",
  "DISCOUNT_USED_UP", "ADDRESS_REQUIRED", "ZONE_REQUIRED", "MIN_ORDER_NOT_REACHED",
  "CUSTOM_CAKES_DISABLED", "LEAD_TIME_TOO_SHORT", "TOO_MANY_IMAGES", "RESERVATIONS_DISABLED",
  "INVALID_GUESTS", "OUTSIDE_WORKING_HOURS", "NO_TABLE_AVAILABLE", "TABLE_ALREADY_BOOKED",
  "INVALID_COURIER", "NOT_A_DELIVERY_ORDER", "QUOTE_NOT_ACCEPTED", "ALREADY_CONVERTED", "FORBIDDEN",
  "NOT_FOUND", "RATE_LIMITED", "VALIDATION", "UPLOAD_FAILED", "INVALID_FILE",
] as const;
export type BusinessErrorKey = (typeof businessErrorKeys)[number];

export function toBusinessError(e: unknown): BusinessErrorKey | "GENERIC" {
  const msg = typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e);
  const hit = businessErrorKeys.find((k) => msg === k || msg.includes(k));
  if (hit) return hit;
  if (/duplicate key|unique/i.test(msg)) return "VALIDATION";
  if (/not allowed|permission denied|row-level security/i.test(msg)) return "FORBIDDEN";
  return "GENERIC";
}

/** Standard result for server actions. */
export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? { data?: undefined } : { data: T }))
  | { ok: false; error: BusinessErrorKey | "GENERIC"; fields?: Record<string, string> };

export function fail(error: BusinessErrorKey | "GENERIC", fields?: Record<string, string>) {
  return { ok: false as const, error, fields };
}
