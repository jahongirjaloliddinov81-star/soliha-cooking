import type { Capability } from "@/lib/auth/permissions";

/**
 * Admin sidebar definition. Each section declares the capability it needs;
 * the sidebar only shows what the signed-in role may use, and each page and
 * server action re-checks the capability on the server.
 */
export type AdminNavItem = {
  href: string;
  labelKey: string; // key in messages "adminNav"
  capability: Capability;
  icon: string;
};

export const adminNav: AdminNavItem[] = [
  { href: "/admin", labelKey: "overview", capability: "dashboard.view", icon: "gauge" },
  { href: "/admin/orders", labelKey: "orders", capability: "orders.manage", icon: "receipt" },
  { href: "/kitchen", labelKey: "kitchen", capability: "kitchen.view", icon: "chef" },
  { href: "/admin/custom-cakes", labelKey: "customCakes", capability: "customCakes.manage", icon: "cake" },
  { href: "/admin/reservations", labelKey: "reservations", capability: "reservations.manage", icon: "calendar" },
  { href: "/admin/delivery", labelKey: "delivery", capability: "orders.manage", icon: "truck" },
  { href: "/admin/customers", labelKey: "customers", capability: "customers.manage", icon: "users" },
  { href: "/admin/messages", labelKey: "messages", capability: "messages.view", icon: "mail" },
  { href: "/admin/catering", labelKey: "catering", capability: "orders.manage", icon: "utensils" },
  { href: "/admin/reviews", labelKey: "reviews", capability: "reviews.moderate", icon: "star" },
  { href: "/admin/products", labelKey: "products", capability: "catalog.manage", icon: "package" },
  { href: "/admin/categories", labelKey: "categories", capability: "catalog.manage", icon: "folder" },
  { href: "/admin/discounts", labelKey: "discounts", capability: "promotions.manage", icon: "percent" },
  { href: "/admin/gallery", labelKey: "gallery", capability: "gallery.manage", icon: "image" },
  { href: "/admin/content", labelKey: "content", capability: "content.manage", icon: "text" },
  { href: "/admin/news", labelKey: "news", capability: "content.manage", icon: "megaphone" },
  { href: "/admin/branches", labelKey: "branches", capability: "content.manage", icon: "map" },
  { href: "/admin/careers", labelKey: "careers", capability: "content.manage", icon: "briefcase" },
  { href: "/admin/faq", labelKey: "faq", capability: "content.manage", icon: "help" },
  { href: "/admin/loyalty", labelKey: "loyalty", capability: "settings.manage", icon: "gift" },
  { href: "/admin/notifications", labelKey: "notifications", capability: "notifications.manage", icon: "bell" },
  { href: "/admin/staff", labelKey: "staff", capability: "staff.manage", icon: "shield" },
  { href: "/admin/settings", labelKey: "settings", capability: "settings.manage", icon: "settings" },
  { href: "/admin/audit", labelKey: "audit", capability: "audit.view", icon: "history" },
];
