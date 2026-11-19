import { notFound } from "next/navigation";
import { PrintButton } from "@/features/admin/orders";
import { formatMoney, tr, type I18nText } from "@/lib/i18n/text";
import { formatPhone } from "@/lib/utils";
import { fmtDateTime, staffPage } from "@/server/admin/page";

/** Printable receipt (80 mm thermal-friendly layout). */
export default async function ReceiptPage({ params }: PageProps<"/[locale]/admin/orders/[id]/receipt">) {
  const { locale, db, business, t } = await staffPage(params, "orders.manage", "/admin/orders");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: o } = await db.from("orders").select("*").eq("id", id).eq("business_id", business.id).maybeSingle();
  if (!o) notFound();
  const { data: items } = await db.from("order_items").select("*").eq("order_id", id).order("created_at");
  const money = (v: number) => formatMoney(v, locale);
  const s = business.settings;

  return (
    <div className="mx-auto max-w-[80mm] bg-white p-4 font-mono text-[12px] leading-snug text-black print:p-0">
      <style>{`@media print { @page { size: 80mm auto; margin: 4mm } body * { visibility: hidden } #receipt, #receipt * { visibility: visible } #receipt { position: absolute; inset: 0 auto auto 0 } }`}</style>
      <div id="receipt">
        <p className="text-center text-base font-bold">{business.name}</p>
        {s.address && <p className="text-center">{tr(s.address, locale)}</p>}
        {s.phones[0] && <p className="text-center">{formatPhone(s.phones[0])}</p>}
        <hr className="my-2 border-dashed border-black" />
        <p>{t("order")}: <b>{o.order_number}</b></p>
        <p>{fmtDateTime(o.created_at, locale)}</p>
        <p>{o.customer_name} · {formatPhone(o.customer_phone)}</p>
        <p>{o.fulfillment === "delivery" ? `${t("delivery")}: ${[o.address_line, o.district].filter(Boolean).join(", ")}` : t("pickup")}</p>
        {o.scheduled_for && <p>{t("scheduledFor")}: {fmtDateTime(o.scheduled_for, locale)}</p>}
        <hr className="my-2 border-dashed border-black" />
        {items?.map((i) => (
          <div key={i.id} className="mb-1">
            <p>{tr(i.product_name as I18nText, locale)}{i.variant_name ? ` (${tr(i.variant_name as I18nText, locale)})` : ""}</p>
            <p className="flex justify-between"><span>{i.quantity} × {money(i.unit_price)}</span><span>{money(i.line_total)}</span></p>
          </div>
        ))}
        <hr className="my-2 border-dashed border-black" />
        <p className="flex justify-between"><span>{t("subtotal")}</span><span>{money(o.subtotal)}</span></p>
        {o.discount_amount > 0 && <p className="flex justify-between"><span>{t("discount")}</span><span>−{money(o.discount_amount)}</span></p>}
        {o.delivery_fee > 0 && <p className="flex justify-between"><span>{t("deliveryFee")}</span><span>{money(o.delivery_fee)}</span></p>}
        {o.tax_amount > 0 && <p className="flex justify-between"><span>{t("tax")}</span><span>{money(o.tax_amount)}</span></p>}
        <p className="flex justify-between text-sm font-bold"><span>{t("total")}</span><span>{money(o.total)}</span></p>
        <p>{t("paymentMethod")}: {t(`pm_${o.payment_method}` as never)} · {t(`pay_${o.payment_status}` as never)}</p>
        {o.customer_note && <p className="mt-1">{t("customerNote")}: {o.customer_note}</p>}
        <hr className="my-2 border-dashed border-black" />
        <p className="text-center">{t("receiptThanks")}</p>
      </div>
      <div className="mt-6 text-center"><PrintButton label={t("print")} /></div>
    </div>
  );
}
