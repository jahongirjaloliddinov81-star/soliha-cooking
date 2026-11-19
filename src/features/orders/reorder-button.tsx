"use client";

import { RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cart } from "@/features/cart/cart-store";
import { useRouter } from "@/i18n/navigation";
import { reorderItems } from "@/server/actions/orders";

export function ReorderButton({ token, className }: { token: string; className?: string }) {
  const t = useTranslations("tracking");
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="gold"
      className={className ?? "w-full"}
      loading={pending}
      onClick={() =>
        start(async () => {
          const items = await reorderItems(token);
          if (!items.length) {
            toast.error(t("reorderUnavailable"));
            return;
          }
          for (const i of items) {
            cart.add({ productId: i.productId, variantId: i.variantId, name: i.name, variantName: i.variantName, unitPrice: i.unitPrice, image: i.image, slug: i.slug }, i.quantity);
          }
          toast.success(t("reorderAdded"));
          router.push("/cart");
        })
      }
    >
      <RotateCcw className="size-4" aria-hidden /> {t("reorder")}
    </Button>
  );
}
