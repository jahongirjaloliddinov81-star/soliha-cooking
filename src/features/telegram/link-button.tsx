"use client";

import { Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/errors";

/** Creates a one-time Telegram deep link on demand, then shows it as a button (opened by the user's own tap). */
export function TelegramLinkButton({ action, label, size = "md", variant = "primary" }: {
  action: () => Promise<ActionResult<{ url: string }>>;
  label: string;
  size?: "sm" | "md";
  variant?: "primary" | "outline";
}) {
  const t = useTranslations("telegram");
  const te = useTranslations("errors");
  const [url, setUrl] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (url) {
    return (
      <div className="space-y-1">
        <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-pill bg-[#229ED9] px-5 font-semibold text-white hover:brightness-110">
          <Send className="size-4" aria-hidden /> {t("openBot")}
        </a>
        <p className="text-xs text-muted">{t("linkHint")}</p>
      </div>
    );
  }
  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      loading={pending}
      onClick={() =>
        start(async () => {
          const r = await action();
          if (r.ok) setUrl(r.data.url);
          else toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
        })
      }
    >
      <Send className="size-4" aria-hidden /> {label}
    </Button>
  );
}
