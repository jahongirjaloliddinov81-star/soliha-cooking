/** Public navigation — every entry is a real page. */
export const primaryNav = [
  { href: "/menu", key: "menu" },
  { href: "/custom-cake", key: "customCake" },
  { href: "/news", key: "news" },
  { href: "/locations", key: "locations" },
  { href: "/catering", key: "catering" },
  { href: "/about", key: "about" },
] as const;

/** Full menu (drawer + footer). */
export const siteNav = [
  { href: "/", key: "home" },
  { href: "/about", key: "about" },
  { href: "/menu", key: "menu" },
  { href: "/cafe-menu", key: "cafeMenu" },
  { href: "/custom-cake", key: "customCake" },
  { href: "/news", key: "news" },
  { href: "/locations", key: "locations" },
  { href: "/catering", key: "catering" },
  { href: "/reservation", key: "reservation" },
  { href: "/careers", key: "careers" },
  { href: "/gallery", key: "gallery" },
  { href: "/faq", key: "faq" },
  { href: "/contact", key: "contact" },
] as const;
