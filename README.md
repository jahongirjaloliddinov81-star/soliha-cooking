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

Other staff (admins, order managers, kitchen, couriers) will be added from **Admin → Staff** (Phase 5).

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
Put the official logo in `public/brand/` (e.g. `logo.png`) and set the path in
`business_settings.logo_url` (Admin → Settings in Phase 5). Until then the business
name is shown as plain text.
