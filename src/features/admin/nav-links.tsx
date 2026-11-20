"use client";

import { Bell, Cake, CalendarDays, ChefHat, FileText, Folder, Gauge, History, Image as ImageIcon, Mail, Package, Percent, Receipt, Settings, ShieldCheck, Star, Truck, Users , UtensilsCrossed, Megaphone, MapPin, Briefcase, CircleHelp, Gift} from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const ICONS = { gauge: Gauge, receipt: Receipt, chef: ChefHat, cake: Cake, calendar: CalendarDays, truck: Truck, users: Users, mail: Mail, star: Star, package: Package, folder: Folder, percent: Percent, image: ImageIcon, text: FileText, bell: Bell, shield: ShieldCheck, settings: Settings, history: History, utensils: UtensilsCrossed, megaphone: Megaphone, map: MapPin, briefcase: Briefcase, help: CircleHelp, gift: Gift } as const;

export function AdminNavLinks({ items }: { items: { href: string; label: string; icon: string; badge?: number }[] }) {
  const pathname = usePathname();
  return (
    <>
      {items.map((i) => {
        const active = i.href === "/admin" ? pathname === "/admin" : pathname.startsWith(i.href);
        const Icon = ICONS[i.icon as keyof typeof ICONS] ?? Gauge;
        return (
          <Link
            key={i.href}
            href={i.href as never}
            aria-current={active ? "page" : undefined}
            className={cn("flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors", active ? "bg-white/15 text-white" : "text-chocolate-100 hover:bg-white/10")}
          >
            <Icon className="size-4 shrink-0 opacity-80" aria-hidden />
            <span className="flex-1">{i.label}</span>
            {!!i.badge && <span className="rounded-full bg-gold-500 px-1.5 text-[11px] font-bold text-chocolate-950">{i.badge}</span>}
          </Link>
        );
      })}
    </>
  );
}
