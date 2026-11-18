import createIntlMiddleware from "next-intl/middleware";
import type { NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { refreshSession } from "@/lib/supabase/proxy";

const intl = createIntlMiddleware(routing);

/**
 * Runs before every page request:
 *  1. Resolves the language (uz at "/", ru at "/ru") and remembers the choice.
 *  2. Refreshes the Supabase session cookie.
 * Authorisation is NOT decided here — every protected page, server action and
 * API route checks roles on the server itself (see src/lib/auth/guards.ts).
 */
export default async function proxy(request: NextRequest) {
  const response = intl(request);
  return refreshSession(request, response);
}

export const config = {
  // Skip API routes, Next internals and static files.
  matcher: ["/((?!api|auth|_next|_vercel|.*\\..*).*)"],
};
