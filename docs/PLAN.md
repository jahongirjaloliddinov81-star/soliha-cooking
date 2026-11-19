# SOLIHA COOKING — Implementation plan & tracker

Legend: ✅ done · 🔜 next · ⬜ not started. Each phase ends with: typecheck, lint, tests, production build, manual check on mobile + desktop, fixes.

## Phase 1 — Inspection & foundation ✅
- ✅ Inspect project folder (was empty → clean start)
- ✅ Next.js 16 + TypeScript + Tailwind v4 scaffold, folder structure
- ✅ Database schema: 7 migrations, 40+ tables, enums, constraints, indexes, triggers
- ✅ Multi-tenant `business_id` design (ROHAT-ready)
- ✅ RLS on every table + role helpers + permission matrix
- ✅ `set_order_status` workflow with role rules + history; kitchen privacy projection
- ✅ No-double-booking constraint for tables; custom-cake quote response flow
- ✅ Notification outbox (dedupe, retry), Telegram update de-dupe, rate limiter
- ✅ Storage buckets (public images, private cake references)
- ✅ Seed: real business info + 12 demo categories (flagged)
- ✅ Supabase server/browser/service clients, session refresh in proxy
- ✅ Server guards (`requirePageCapability`, `assertCapability`)
- ✅ Uzbek/Russian routing, messages, language switcher (remembered)
- ✅ Design tokens, fonts, base components, logo slot, `/design-system` preview
- ✅ Layout shells: public site, admin, kitchen; login, forbidden, 404
- ✅ Tests: 26 database tests + 6 unit tests, all passing; production build clean
- ✅ Supabase project connected · ⬜ Waiting on owner: official logo file, real working hours

## Phase 2 — Public website ✅
- ✅ Header + mobile menu, homepage (hero, categories, popular, why-us, custom-cake promo, gallery, testimonials, location, promo banners)
- ✅ Catalog `/menu` with URL-synced filters; product detail with variants, allergens, related
- ✅ Café menu, gallery, about, contact (messages stored + sent to Telegram), privacy & terms
- ✅ Demo data (all flagged `is_demo`, removable in Admin → Settings)
- ✅ SEO: per-page metadata, OG image, JSON-LD, `sitemap.xml`, `robots.txt`; optional GA4

## Phase 3 — E-commerce ✅
- ✅ Cart (browser + DB sync after login), discount codes, 5-step checkout, server-side `place_order`
- ✅ Order tracking page with timeline; customer accounts (profile, addresses, orders, reorder, favorites, reviews, notifications, password)

## Phase 4 — Café operations ✅
- ✅ Custom cakes: form + private multi-image upload, tracking, accept/reject quote
- ✅ Table reservations with double-booking protection; reviews → moderation

## Phase 5 — Dashboards ✅
- ✅ Admin overview: KPIs, daily/monthly revenue charts, best sellers, revenue by category, recent orders
- ✅ Orders: filters, new-order highlight, auto refresh, detail, status buttons, cancel with reason, courier, delivery info, payment, internal notes, printable 80 mm receipt
- ✅ Products (variants, allergens, photos with progress, cover), categories (image, reorder)
- ✅ Custom cakes (private photos via signed URLs, quote, accepted-by-phone, convert to order), reservations (day/week, reschedule, tables), customers (block, notes), delivery (zones, settings, hours, courier assignment), discounts & banners, gallery & albums, reviews, site texts, settings, staff (admin creates logins + passwords + roles), messages, audit log
- ✅ Kitchen `/kitchen`: realtime board, sound alerts, urgent/overdue indicators, accept/preparing/ready, notes, search, filters, 24 h history
- ✅ Courier `/courier`: assigned deliveries, call / map buttons, status buttons

## Phase 6 — Notifications ✅ (needs credentials)
- ✅ In-app notification centre (Realtime)
- ✅ Telegram: outbox worker + daily cron + instant send, webhook (secret header, chat authorisation, inline status buttons), templates editor, outbox log + retry, connect-webhook button
- ✅ SMS adapter (Eskiz) — activates when SMS_PROVIDER / SMS_API_KEY are set

## Phase 7 — Polish & QA 🔜
- ✅ Security advisors reviewed (migration 1200), security headers, upload validation
- ✅ Tests: 49 database + 9 unit/i18n tests; production build clean
- ⬜ Owner walkthrough on phone + desktop with real products and photos
- ⬜ End-to-end browser tests

## Decisions to confirm with the owner
1. **Customer login method.** Decided: phone number + one-time code in Telegram (own bot, or Telegram Gateway), and Google. No customer passwords. After the first login a short sign-up step (`/welcome`): name, unique @username, optional birthday. Staff use login + password.
2. **Online payments** (Payme / Click / Uzum) are hidden until a provider contract exists.
3. **Delivery** is OFF until delivery zones and fees are entered.
4. Russian translation of the slogan "TORTlar olami!" is seeded as "Мир тортов!" — editable in Admin → Content.
