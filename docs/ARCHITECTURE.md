# SOLIHA COOKING — Architecture

## 1. Technology stack

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js 16** (App Router, React 19, TypeScript) | Server rendering for SEO and speed, server actions for secure forms, one codebase for site + admin + kitchen |
| Styling | **Tailwind CSS v4** + design tokens in `src/app/globals.css` | Consistent brand system, tiny CSS output |
| Animation | **Framer Motion** (lightweight use, honours "reduce motion") | Elegant transitions without heavy 3D engines |
| Database | **Supabase Postgres** | Relational data, constraints, transactions, Row Level Security |
| Auth | **Supabase Auth** (secure sessions, hashed passwords) | Server-verified sessions via `@supabase/ssr` |
| Files | **Supabase Storage** | Product/gallery images (public), custom-cake reference photos (private) |
| Real-time | **Supabase Realtime** | Live kitchen board, order tracking, notification center |
| i18n | **next-intl** | Uzbek at `/`, Russian at `/ru`, choice remembered in a cookie |
| Validation | **Zod** + React Hook Form | Same rules on client and server |
| Telegram | Official **Bot API** via webhook (`/api/telegram/webhook`) | Real admin notifications with inline action buttons |
| Hosting | Vercel (recommended) + Supabase cloud | Zero-ops; works with any Node host |
| Tests | Vitest + PGlite (in-memory Postgres) | Database security rules tested without Docker |

Fonts are self-hosted (Cormorant Garamond for headings, Manrope for text); both cover Latin and Cyrillic.

## 2. Folder structure

```
soliha-cooking/
├─ messages/                 uz.json, ru.json — every UI string in both languages
├─ public/brand/             official logo files (logo.png / logo.svg)
├─ supabase/
│  ├─ migrations/            versioned SQL schema (run in order)
│  └─ seed.sql               real business info + flagged demo categories
├─ tests/db/                 database security & workflow tests (PGlite)
├─ docs/                     ARCHITECTURE.md, PLAN.md
└─ src/
   ├─ proxy.ts               language routing + session refresh (Next 16 "proxy")
   ├─ app/[locale]/
   │  ├─ (site)/             public website (header + footer layout)
   │  ├─ admin/              admin dashboard (server-guarded)
   │  ├─ kitchen/            kitchen dashboard (server-guarded)
   │  └─ courier/            delivery staff view (phase 5)
   ├─ app/api/               route handlers: telegram webhook, cron worker (phase 6)
   ├─ components/ui/         design-system primitives (Button, Card, Input, Badge…)
   ├─ components/layout/     header, footer, language switcher
   ├─ components/brand/      Logo, social icons
   ├─ components/motion/     animation helpers
   ├─ features/<domain>/     feature modules: catalog, cart, checkout, orders,
   │                         custom-cakes, reservations, notifications, admin, kitchen
   ├─ server/                server-only data access + server actions
   ├─ lib/auth/              permissions matrix + server guards
   ├─ lib/supabase/          server / browser / service-role clients
   ├─ lib/i18n/              tr() for DB translations, money formatting
   ├─ i18n/                  routing, navigation, request config
   └─ config/                env access (public vs server-only)
```

## 3. Multi-business (tenant) design — ready for ROHAT

* Every business-owned table has `business_id → businesses.id`.
* A deployment serves one business, chosen by `NEXT_PUBLIC_BUSINESS_SLUG`.
* Human-readable numbers use the business prefix (`SC-00125`, `SC-K-00007` for custom cakes, `SC-R-00003` for reservations).
* Staff roles are **per business** (`staff_members`), so a person can work for Soliha without any access to another business.
* Adding Rohat later = insert a `businesses` row + settings, deploy the same code with `NEXT_PUBLIC_BUSINESS_SLUG=rohat`, add its brand theme. No schema changes.

## 4. Data model (summary)

| Area | Tables |
|---|---|
| Tenancy & people | `businesses`, `business_settings`, `profiles`, `staff_members`, `customers`, `addresses` |
| Catalog | `categories`, `products`, `product_images`, `product_variants`, `favorites`, `reviews` |
| Commerce | `carts`, `cart_items`, `orders`, `order_items`, `order_status_history`, `payments`, `discount_codes`, `delivery_zones`, `delivery_assignments`, `kitchen_tickets` |
| Café | `cafe_tables`, `reservations` |
| Custom cakes | `custom_cake_requests`, `custom_cake_images`, `custom_cake_status_history` |
| Content | `content_blocks`, `promotions`, `gallery_albums`, `gallery_images` |
| Notifications | `notifications`, `notification_templates`, `telegram_admin_chats`, `notification_outbox` |
| Operations | `audit_logs`, `internal_notes`, private `rate_limits`, `telegram_processed_updates`, `business_counters` |

Conventions: translated text is `jsonb {"uz": …, "ru": …}` (Uzbek required, validated by a CHECK); money is whole UZS in `bigint`; every row has timestamps; foreign keys are indexed; demo rows carry `is_demo = true` so they can be listed, labelled and purged.

Mapping to the suggested entity list: `tables` → `cafe_tables`; `staff` → `staff_members`; `user_roles` → the `role` column of `staff_members`; `ingredients` → translated `products.ingredients` text + `allergens` codes (a separate ingredients table can be added later if inventory tracking is needed).

## 5. Security model

1. **Row Level Security on every table.** Customers see only their own orders, addresses, favorites and notifications. Anonymous visitors only see public catalog/content.
2. **Roles are checked in the database** by `private.has_role()` (schema `private` is not exposed through the API).
3. **Order status can only change through `public.set_order_status()`**, which enforces who may do which transition and always writes `order_status_history`. A trigger blocks any direct status UPDATE.

   | Role | Allowed |
   |---|---|
   | Super Admin / Admin / Order Manager | any transition on open orders, cancel |
   | Kitchen | confirmed → preparing → ready |
   | Delivery (assigned courier only) | ready → handed to courier → on the way → delivered |

4. **Kitchen privacy:** kitchen staff cannot read `orders` (phone, address, prices). They read `kitchen_tickets`, a trigger-maintained projection with first name, items, notes and due time only.
5. **Only super admins grant roles** (an admin cannot promote themselves).
6. **Server-side guards** (`src/lib/auth/guards.ts`): every protected page calls `requirePageCapability`, every server action calls `assertCapability`. The UI hiding a button is never the only protection.
7. **Orders, reservations and custom-cake requests are created only by server code**, which recalculates prices from the database, applies rate limits and validates input. Client-sent prices are never trusted.
8. **Secrets stay on the server:** `SUPABASE_SECRET_KEY`, `TELEGRAM_BOT_TOKEN` are read only in `server-only` modules.
9. **Private uploads:** custom-cake reference photos go to a private bucket; staff view them via short-lived signed URLs.
10. **Audit log** records changes to products, prices, categories, discounts, delivery zones, settings, staff roles, reservations and custom cakes.
11. **Rate limiting** (`public.hit_rate_limit`) for login, checkout and public forms.
12. Security headers (nosniff, frame-deny, referrer policy) set in `next.config.ts`.

## 6. Order & notification flow

```
Customer checkout (server action)
  └─ transaction: customer upsert → order + items (prices from DB) → history row
                  → notification_outbox rows (Telegram admins, in-app)
  └─ response: order number + tracking link (/track/<token>)
Worker (/api/cron/notifications, every minute + immediately after checkout)
  └─ claim_outbox_batch() → send via Telegram Bot API → mark sent / retry with backoff
Telegram button press → /api/telegram/webhook (secret header verified,
  update_id de-duplicated, chat authorised) → set_order_status()
Status change → kitchen_tickets updated (Realtime → kitchen board)
              → customer in-app notification (+ Telegram/SMS when configured)
```
If Telegram is down, the order is still saved; the message stays in the outbox and is retried. Nothing is marked "sent" until the provider confirms.

## 6a. Telegram platform (one business, two channels)
The bot and the Telegram Mini App are another front door to the SAME backend — no Telegram-only tables for orders, carts or bookings.

```
Telegram chat ──► /api/telegram/webhook ──► src/server/telegram/bot.ts
   (secret header, update de-dup)            ├─ native screens: menu (categories), my orders, promotions,
                                             │  address, contact, profile + notification switches, language
                                             ├─ linking: shared own contact (verified phone) · website token (C…)
                                             │  · staff token (S…) · admin group token (G…)
                                             └─ staff buttons: sender's linked staff role is checked
Mini App button ──► /tg?to=/path ──► POST /api/telegram/webapp-auth
                      (init data HMAC + freshness verified with the bot token)
                      → linked account → normal website session → the real page
                        (/menu, /cart, /checkout, /custom-cake, /reservation, /order/…, /account, /admin, /kitchen, /courier)
```

* **Identity** — `telegram_accounts` (server-only) ties a Telegram user to a website profile. Linking happens only through a
  verified phone (Telegram contact whose `user_id` equals the sender, or a login code delivered in Telegram) or a one-time
  token created by the signed-in website user. Names are never used to merge accounts.
* **Customer notifications** — `private.notify_user()` writes the in-app notification and, if the customer linked Telegram
  and kept order notifications on, an outbox row (`entity: customer`) in their language. One row per notification
  (dedupe key `tgu:<notification id>`); a blocked bot marks the account and stops retries.
* **Staff & groups** — connected with one-time deep links from Account / Admin → Notifications; chat IDs are stored
  server-side only and never shown or typed.
* **Mini App frames** — `frame-ancestors` allows Telegram only. Telegram's mobile and desktop apps open the Mini App in
  their own web view; on web.telegram.org (an iframe) browsers may block the session cookie.

### Custom cake in the chat
`cake-flow.ts` is a pure state machine (no I/O, unit-tested); `cake-bot.ts` stores its state in
`telegram_conversations` (server-only, expires after 2 h), downloads photos with `getFile`, uploads them
to `custom-cake-references/<business>/telegram/`, and calls `create_custom_cake_request` with
`cakeRequestPayload()` — the same function and payload shape as the website form. Callback data `cc:*`;
any menu command leaves the conversation.

## 7. Internationalisation

* URL: Uzbek `/…` (default), Russian `/ru/…`. Choice stored in `NEXT_LOCALE` cookie for one year.
* Static UI text: `messages/uz.json`, `messages/ru.json`.
* Database content: `tr(field, locale)` picks Russian when present, otherwise Uzbek.
* Notification templates are stored per language in `notification_templates`.
* `<html lang>`, hreflang alternates and canonical URLs are set per locale.

## 8. Design system

Tokens live in `src/app/globals.css` (`@theme`). The colour roles:

* **Page:** light warm grey `ivory` (#F4F3F0); every section sits in a **white rounded sheet** (`.sheet`, `PageShell`, `Sheet`).
* **Gold #DCC38B:** the brand accent — cart button, active states, badges, the gold half of headlines (`TwoTone`, `.tone-gold`).
* **Ink (token name `burgundy`):** primary buttons and links. **Chocolate scale:** text (neutral warm greys).
* **Beige (`blush`, `beige`):** pill controls (`.pill`), tiles, form panels.
* Buttons: `.pill-gold`, `.pill-ink`, `.pill`, or the `Button` component.

The historic token names were kept on purpose so existing screens re-themed without rewrites.

Typography: Merriweather 400/700/900 (display, Latin + Cyrillic), Manrope (UI). Components: `Button` (primary/gold/outline/ghost with a gold sheen on hover), `Card`, `Badge`, `Input`, `Textarea`, `SectionHeading`, `Skeleton`, `Logo`, `Reveal` (scroll animation). Living preview at `/design-system` (development only).

**Logo:** the official file goes in `public/brand/` and is set in Admin → Settings. Until then a plain typographic wordmark of the business name is shown — not an invented brand mark.
