# SOLIHA COOKING

Premium bakery, cake shop & café platform: public website, online ordering, custom cakes,
table reservations, customer accounts, admin dashboard, kitchen dashboard and Telegram
notifications. Uzbek (default) and Russian.

* Architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
* Plan & progress tracker: [`docs/PLAN.md`](docs/PLAN.md)

---

## Setup on Windows (step by step)

### 1. Install Node.js (one time)
1. Go to https://nodejs.org and download the **LTS** version (22 or newer).
2. Run the installer, click *Next* through all steps (keep defaults).
3. Open **PowerShell** (Start menu → type `PowerShell`) and check:
   ```powershell
   node -v
   npm -v
   ```
   Both should print a version number.

### 2. Install the project's packages
```powershell
cd C:\Projects\soliha-cooking
npm install
```
This downloads everything into a `node_modules` folder (a few minutes the first time).

### 3. Create the Supabase project (database, login, file storage)
1. Sign in at https://supabase.com → **New project** (region: closest to Uzbekistan, e.g. Frankfurt).
2. When it's ready, open **Project Settings → API Keys** and copy:
   * Project URL
   * Publishable key
   * Secret key (keep this private!)
3. In the project folder, copy the template:
   ```powershell
   copy .env.example .env.local
   ```
   Open `.env.local` in VS Code and paste the three values.

### 4. Create the database tables
Easiest way, with the Supabase CLI that is already installed in the project:
```powershell
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push --include-seed
```
(`YOUR_PROJECT_REF` is the code in your project URL: `https://YOUR_PROJECT_REF.supabase.co`.)

### 5. Run the website
```powershell
npm run dev
```
Open http://localhost:3000 (Uzbek) or http://localhost:3000/ru (Russian).
Design system preview: http://localhost:3000/design-system

### 6. Create the first administrator
1. Supabase dashboard → **Authentication → Users → Add user** → enter email + password, tick *Auto confirm*.
2. Supabase dashboard → **SQL Editor**, run (replace the email):
   ```sql
   insert into public.staff_members (business_id, user_id, role)
   select b.id, u.id, 'super_admin'
   from public.businesses b, auth.users u
   where b.slug = 'soliha-cooking' and u.email = 'owner@example.com';
   ```
3. Go to http://localhost:3000/login and sign in → you land in `/admin`.

Other staff are created inside the site — no SQL needed (see *Running the business* below).

---

## Running the business (Admin panel)

Sign in at `/login`. Staff land on their own screen automatically: admins → `/admin`, kitchen → `/kitchen`, couriers → `/courier`.

| Task | Where |
|---|---|
| **Add a worker** (login + password + role) | Admin → **Staff** → *Add worker*. Give the worker their login and password; they sign in at `/login` by typing the login. *Reset password* creates a new one (shown once). |
| Roles | **Super admin** – everything · **Admin** – products, settings, staff (except admins) · **Order manager** – orders, cakes, reservations, customers, reviews · **Kitchen** – kitchen board only · **Courier** – own deliveries only |
| Add products & photos | Admin → **Products** → *Add product* → save → upload photos (first photo = cover) |
| Categories | Admin → **Categories** (image, order arrows, show in shop / café menu) |
| Delivery zones, fees, hours | Admin → **Delivery** |
| Logo, phones, address, working hours, payments | Admin → **Settings** |
| Homepage / About / Privacy texts | Admin → **Site texts** (empty = built-in text) |
| Promo codes and homepage banners | Admin → **Discounts** |
| Remove demo products/orders | Admin → **Settings** → *Remove demo data* |

## Telegram notifications (step by step)
1. In Telegram open **@BotFather** → `/newbot` → choose a name → copy the **token**.
2. Vercel → project **soliha-cooking** → *Settings → Environment Variables*, add:
   * `TELEGRAM_BOT_TOKEN` = the token
   * `TELEGRAM_WEBHOOK_SECRET` = any long random text (letters/numbers, e.g. 40 characters)
   * `CRON_SECRET` = another long random text
   Then *Deployments → ⋯ → Redeploy*.
3. Admin → **Notifications** → *Connect webhook* → *Check bot* should show ✅.
4. Write `/start` to your bot (or add the bot to your admins' group and write `/start` there). The bot replies with the **chat ID**.
5. Admin → Notifications → *Add chat* → paste the chat ID → *Test message*.
New orders, cake requests, reservations and contact messages now arrive with buttons (Confirm, Preparing, Ready…).

## Customer sign-in (no passwords)
Customers never register with a password:
* **Phone + Telegram code** — they type their number, the code arrives in Telegram. Needs the Telegram bot set up (section above). The first time, they open the bot and press *Share number*; after that codes arrive automatically.
  Optional: `TELEGRAM_GATEWAY_TOKEN` (gateway.telegram.org, paid per code) sends codes without opening the bot.
* **Google (Gmail)** — the button appears automatically once Google is switched on in Supabase:
  1. https://console.cloud.google.com → create a project → *APIs & Services → OAuth consent screen* (External, app name SOLIHA COOKING).
  2. *Credentials → Create credentials → OAuth client ID → Web application*.
     Authorized redirect URI: `https://oadqdzxoxzifmdmlxjzi.supabase.co/auth/v1/callback`
  3. Copy the Client ID and Client secret → Supabase → *Authentication → Sign In / Providers → Google* → paste → Enable.
* **First login = sign-up.** A new customer (phone or Google) is taken to `/welcome` once to enter their name, a unique `@username`, an optional birthday (and an optional phone for Google accounts). They can change these later in *Account → Profile*.
* **Staff** sign in with the login and password the admin created (small "Staff" link on the login page).

## SMS (optional)
Set `SMS_PROVIDER=eskiz`, `SMS_API_KEY=your-eskiz-email:your-eskiz-password`, `SMS_SENDER=4546` in Vercel, redeploy, then enable *SMS to customers* in Admin → Notifications.

---

## Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the site locally with live reload |
| `npm run build` / `npm start` | Production build / run it |
| `npm test` | All automated tests (database security + unit) |
| `npm run test:db` | Database tests only (runs in memory, no internet needed) |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | Code style check |
| `npm run check` | Everything above, in order |

## Environment variables
See [`.env.example`](.env.example). Variables starting with `NEXT_PUBLIC_` are visible in the browser;
`SUPABASE_SECRET_KEY` and `TELEGRAM_BOT_TOKEN` are server-only and must never be shared.

## Logo
Upload the official logo in Admin → **Settings** → *Logo* (upload). Until then the business name is shown as plain text.
