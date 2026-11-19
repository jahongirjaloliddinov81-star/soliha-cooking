import type uz from "../messages/uz.json";
import type { locales } from "./i18n/routing";

// Type-safe translations: using a key that doesn't exist in uz.json is a
// TypeScript error. tests/i18n.test.ts checks ru.json has exactly the same keys.
declare module "next-intl" {
  interface AppConfig {
    Locale: (typeof locales)[number];
    Messages: typeof uz;
  }
}
