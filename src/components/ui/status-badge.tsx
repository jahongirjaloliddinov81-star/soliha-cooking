import { cn } from "@/lib/utils";

const tones: Record<string, string> = {
  // orders
  received: "bg-sky-50 text-sky-800 ring-sky-200",
  pending_confirmation: "bg-sky-50 text-sky-800 ring-sky-200",
  confirmed: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  preparing: "bg-amber-50 text-amber-800 ring-amber-200",
  ready: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  handed_to_courier: "bg-violet-50 text-violet-800 ring-violet-200",
  on_the_way: "bg-violet-50 text-violet-800 ring-violet-200",
  delivered: "bg-chocolate-50 text-chocolate-700 ring-chocolate-200",
  picked_up: "bg-chocolate-50 text-chocolate-700 ring-chocolate-200",
  cancelled: "bg-red-50 text-red-700 ring-red-200",
  // custom cakes
  new: "bg-sky-50 text-sky-800 ring-sky-200",
  under_review: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  waiting_customer: "bg-amber-50 text-amber-800 ring-amber-200",
  quoted: "bg-gold-100 text-gold-800 ring-gold-200",
  accepted: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  in_production: "bg-amber-50 text-amber-800 ring-amber-200",
  rejected: "bg-red-50 text-red-700 ring-red-200",
  // reservations
  pending: "bg-sky-50 text-sky-800 ring-sky-200",
  arrived: "bg-violet-50 text-violet-800 ring-violet-200",
  completed: "bg-chocolate-50 text-chocolate-700 ring-chocolate-200",
  no_show: "bg-red-50 text-red-700 ring-red-200",
  // outbox
  sent: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  failed: "bg-red-50 text-red-700 ring-red-200",
  skipped: "bg-chocolate-50 text-chocolate-600 ring-chocolate-200",
  sending: "bg-amber-50 text-amber-800 ring-amber-200",
  approved: "bg-emerald-50 text-emerald-800 ring-emerald-200",
};

export function StatusBadge({ status, label, className }: { status: string; label: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", tones[status] ?? tones.delivered, className)}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {label}
    </span>
  );
}
