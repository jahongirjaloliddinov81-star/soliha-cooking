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
- ⬜ Waiting on owner: official logo file, working hours, Supabase project

## Phase 2 — Public website 🔜
- ⬜ Header navigation + mobile menu (all links to real pages)
- ⬜ Homepage: hero (logo, slogans, animated background, CTAs), categories, popular products, why-us, custom-cake promo, gallery, testimonials (sample-labelled), location + map, promo banners
- ⬜ Catalog `/menu` with search, category, price, popular, new, available, discounted filters (URL-synced)
- ⬜ Product detail `/product/[slug]`: gallery, variants, quantity, ingredients/allergens, related
- ⬜ Café menu `/cafe-menu`; Gallery `/gallery`; About `/about`; Contact `/contact`; Privacy & Terms
- ⬜ Demo data seed (products/variants/images flagged `is_demo`) + dev-only demo mode
- ⬜ SEO: metadata per page, OG images, JSON-LD (Bakery/LocalBusiness, Product), sitemap.xml, robots.txt

## Phase 3 — E-commerce
- ⬜ Cart (anonymous in browser, synced to DB after login), sizes, quantities, notes, discount codes
- ⬜ 5-step checkout; server-side `place_order` (prices from DB, zone fee, min order, free threshold, discount validation, rate limit)
- ⬜ Order confirmation + tracking page `/track/[token]` with visual timeline (Realtime)
- ⬜ Customer accounts: register/login/logout, profile, phone, addresses, order history, repeat order, favorites, reviews
- ⬜ Delivery zones & fees shown before confirmation

## Phase 4 — Café operations
- ⬜ Custom cake page (full form, multi-image upload with preview/progress/validation, private storage)
- ⬜ Custom cake tracking + accept/reject quote
- ⬜ Table reservations (availability, table selection when enabled, double-booking protection)
- ⬜ Review submission + moderation queue

## Phase 5 — Dashboards
- ⬜ Admin overview: KPIs + charts from real data, empty states
- ⬜ Orders (search, filters, details, status, courier assignment, notes, cancel, printable receipt, new-order highlight)
- ⬜ Products/categories CRUD (image upload with progress, variants, reorder)
- ⬜ Customers, reservations (calendar day/week), custom cakes (quotes → convert to order), delivery (zones, couriers), gallery, reviews, discounts/promotions, site content, settings, staff & roles, audit log
- ⬜ Kitchen dashboard `/kitchen`: realtime tickets, sound alerts, urgency, sorting, search, filters, history
- ⬜ Courier view `/courier`: assigned deliveries + status buttons

## Phase 6 — Notifications
- ⬜ In-app notification center (Realtime)
- ⬜ Telegram bot: outbox worker, webhook (secret verification, chat authorisation, inline buttons → `set_order_status`), templates editor, delivery log
- ⬜ SMS provider adapter (e.g. Eskiz) — activated only with real credentials

## Phase 7 — Polish & QA
- ⬜ Animation & 3D-effect pass (performance budget), responsive audit (320px → desktop), accessibility audit
- ⬜ Performance: image sizes, caching, Lighthouse
- ⬜ Security review (RLS advisors, headers, upload validation)
- ⬜ End-to-end tests for the 25 workflows in the brief
- ⬜ Final handover documentation

## Decisions to confirm with the owner
1. **Customer login method.** Default: email + password (works today). Phone + SMS code needs an SMS provider (Eskiz/Playmobile) — can be added in Phase 6.
2. **Online payments** (Payme / Click / Uzum) are hidden until a provider contract exists.
3. **Delivery** is OFF until delivery zones and fees are entered.
4. Russian translation of the slogan "TORTlar olami!" is seeded as "Мир тортов!" — editable in Admin → Content.
