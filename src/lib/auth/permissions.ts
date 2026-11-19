/**
 * Role → capability matrix used by the app (navigation, page guards, server
 * actions). The database enforces the same rules with RLS and
 * public.set_order_status(), so hiding a button is never the only protection.
 */
export const roles = ["super_admin", "admin", "order_manager", "kitchen", "delivery"] as const;
export type AppRole = (typeof roles)[number];

export const capabilities = {
  "dashboard.view":        ["super_admin", "admin", "order_manager"],
  "orders.manage":         ["super_admin", "admin", "order_manager"],
  "customers.manage":      ["super_admin", "admin", "order_manager"],
  "reservations.manage":   ["super_admin", "admin", "order_manager"],
  "customCakes.manage":    ["super_admin", "admin", "order_manager"],
  "reviews.moderate":      ["super_admin", "admin", "order_manager"],
  "catalog.manage":        ["super_admin", "admin"],
  "gallery.manage":        ["super_admin", "admin"],
  "promotions.manage":     ["super_admin", "admin"],
  "delivery.configure":    ["super_admin", "admin"],
  "content.manage":        ["super_admin", "admin"],
  "settings.manage":       ["super_admin", "admin"],
  "notifications.manage":  ["super_admin", "admin"],
  "staff.manage":          ["super_admin", "admin"],   // admins may add order managers, kitchen & couriers only (enforced in actions)
  "audit.view":            ["super_admin", "admin"],
  "messages.view":         ["super_admin", "admin", "order_manager"],
  "kitchen.view":          ["super_admin", "admin", "order_manager", "kitchen"],
  "kitchen.updateStatus":  ["super_admin", "admin", "order_manager", "kitchen"],
  "delivery.myOrders":     ["delivery"],
} as const satisfies Record<string, readonly AppRole[]>;

export type Capability = keyof typeof capabilities;

export function can(userRoles: readonly AppRole[], capability: Capability): boolean {
  const allowed: readonly AppRole[] = capabilities[capability];
  return userRoles.some((r) => allowed.includes(r));
}

/** Where a staff member lands after signing in. */
export function staffHome(userRoles: readonly AppRole[]): "/admin" | "/kitchen" | "/courier" | null {
  if (can(userRoles, "dashboard.view")) return "/admin";
  if (can(userRoles, "kitchen.view")) return "/kitchen";
  if (can(userRoles, "delivery.myOrders")) return "/courier";
  return null;
}
