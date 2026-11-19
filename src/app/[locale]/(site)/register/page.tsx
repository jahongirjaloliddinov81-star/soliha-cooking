import { redirect } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";

/** Customers sign in with Telegram (phone) or Google — there is no separate register page any more. */
export default async function Page({ params }: PageProps<"/[locale]/register">) {
  const { locale } = (await params) as { locale: Locale };
  redirect({ href: "/login", locale });
}
