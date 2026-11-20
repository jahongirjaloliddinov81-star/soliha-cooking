"use client";

import { Bell, Gift, Heart, KeyRound, MapPin, MessageSquareHeart, Package, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const items = [
  { href: "/account", key: "overview", icon: UserRound },
  { href: "/account/orders", key: "orders", icon: Package },
  { href: "/account/loyalty", key: "loyalty", icon: Gift },
  { href: "/account/favorites", key: "favorites", icon: Heart },
  { href: "/account/addresses", key: "addresses", icon: MapPin },
  { href: "/account/notifications", key: "notifications", icon: Bell },
  { href: "/account/reviews", key: "reviews", icon: MessageSquareHeart },
  { href: "/account/password", key: "password", icon: KeyRound },
] as const;

export function AccountNav({ showPassword = false }: { showPassword?: boolean }) {
  const t = useTranslations("account");
  const pathname = usePathname();
  return (
    <nav aria-label={t("eyebrow")} className="-mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0">
      {items.filter((i) => showPassword || i.key !== "password").map(({ href, key, icon: Icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn("flex shrink-0 items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors", active ? "bg-chocolate-900 text-white" : "bg-white text-chocolate-700 shadow-soft hover:text-burgundy-600 lg:bg-transparent lg:shadow-none lg:hover:bg-white")}
          >
            <Icon className="size-4" aria-hidden /> {t(`nav_${key}`)}
          </Link>
        );
      })}
    </nav>
  );
}
