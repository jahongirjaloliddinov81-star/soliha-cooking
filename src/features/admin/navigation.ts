import type { Capability } from "@/lib/auth/permissions";

/**
 * Admin sidebar definition. Each section declares the capability it needs;
 * the sidebar only shows what the signed-in role may use, and each page
 * re-checks the capability on the server.
 * `available` flips to true when the section's page is implemented, so the
 * sidebar never links to pages that don't exist yet.
 */
export type AdminNavItem = {
  href: string;
  labelKey: string; // key in messages "adminNav"
  capability: Capability;
  phase: number;
  available: boolean;
};

export const adminNav: AdminNavItem[] = [
  { href: "/admin", labelKey: "overview", capability: "dashboard.view", phase: 1, available: true },
  { href: "/admin/orders", labelKey: "orders", capability: "orders.manage", phase: 5, available: false },
  { href: "/admin/custom-cakes", labelKey: "customCakes", capability: "customCakes.manage", phase: 5, available: false },
  { href: "/admin/reservations", labelKey: "reservations", capability: "reservations.manage", phase: 5, available: false },
  { href: "/admin/products", labelKey: "products", capability: "catalog.manage", phase: 5, available: false },
  { href: "/admin/categories", labelKey: "categories", capability: "catalog.manage", phase: 5, available: false },
  { href: "/admin/customers", labelKey: "customers", capability: "customers.manage", phase: 5, available: false },
  { href: "/admin/delivery", labelKey: "delivery", capability: "delivery.configure", phase: 5, available: false },
  { href: "/admin/discounts", labelKey: "discounts", capability: "promotions.manage", phase: 5, available: false },
  { href: "/admin/gallery", labelKey: "gallery", capability: "gallery.manage", phase: 5, available: false },
  { href: "/admin/reviews", labelKey: "reviews", capability: "reviews.moderate", phase: 5, available: false },
  { href: "/admin/content", labelKey: "content", capability: "content.manage", phase: 5, available: false },
  { href: "/admin/notifications", labelKey: "notifications", capability: "notifications.manage", phase: 6, available: false },
  { href: "/admin/staff", labelKey: "staff", capability: "staff.manage", phase: 5, available: false },
  { href: "/admin/settings", labelKey: "settings", capability: "settings.manage", phase: 5, available: false },
];
