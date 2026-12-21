# GroomBook

An offline-first Progressive Web App for solo and mobile dog groomers in the USA.

GroomBook is a pet-first record book and rebooking tool:

- Owners with many pets; full pet profiles with groom history (style, blade, coat condition, before/after photos)
- Rabies / vaccine expiry tracking with alerts
- "Due to rebook" list with one-tap reminder texts sent from the groomer's own phone (`sms:` links, no SMS cost)
- Price calculator (size + coat + matting + add-ons) with a traceable breakdown
- Calendar (day/week), check-in → groom notes → checkout with tips, receipts, income reports
- Matting/behavior acknowledgments with photos and an on-screen owner signature
- Printable PDFs: receipts, intake form, grooming release/consent
- Full JSON backup/restore (including photos)

**There is no server, no login and no cloud.** All data stays on the device in IndexedDB. The app works fully offline after the first load.

The app name lives in one place: `src/config.ts` (`APP_NAME`), plus the PWA manifest strings in `vite.config.ts` and the `<title>` in `index.html`.

## Tech stack

TypeScript (strict) · React 18 · Vite 6 · Tailwind CSS 3 · React Router 6 · Dexie 4 (IndexedDB) · Zod · vite-plugin-pwa (Workbox) · date-fns · jsPDF · lucide-react · Vitest + React Testing Library · Playwright + axe-core · ESLint + Prettier.

## Requirements

Node.js 20.19+ (or 22+) and npm 10+.

## Run locally

```bash
npm install
npm run dev          # http://localhost:5173 (service worker disabled in dev)
```

To try the real offline/PWA behaviour, use a production build:

```bash
npm run build
npm run preview      # http://localhost:4173
```

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck + production build to `dist/` (includes service worker and manifest) |
| `npm run preview` | Serve `dist/` on port 4173 |
| `npm run typecheck` | `tsc` in strict mode, no emit |
| `npm run lint` | ESLint |
| `npm run format` | Prettier |
| `npm run test` | Vitest unit + component tests |
| `npm run test:coverage` | Unit tests with coverage for `src/domain` (fails under 90 % lines) |
| `npm run test:e2e` | Playwright on desktop Chromium and Pixel 7 (builds and starts `vite preview` itself) |
| `npm run test:all` | typecheck → lint → unit tests with coverage → build → e2e |

First time running e2e tests: `npx playwright install chromium`.

## Project structure

```
src/
  app/          routes, layout, global search, theme
  db/           schema.ts (Zod types + DB version), db.ts (Dexie), migrations.ts, repo.ts, seed/ (demo data)
  domain/       pure business logic: pricing, rebook, vaccines, payments, sms, backup, format, reports, search
  features/     one folder per screen area (today, calendar, clients, pets, appointments, rebook, vaccines, pricing, reports, forms, backup, settings)
  components/   shared UI (buttons, inputs, modal, badges, photo picker, signature pad)
  lib/          browser helpers (photo compression, PDF, storage)
  pwa/          install prompt, update toast, storage persistence
tests/
  unit/         Vitest tests (domain logic, DB layer, components)
  e2e/          Playwright specs
  fixtures/     test images
```

Money is stored as integer cents everywhere. See `DECISIONS.md` for all design decisions.

## Data model & migrations

`src/db/schema.ts` holds the Zod schemas and `DB_VERSION` (currently 1). `src/db/migrations.ts` holds the Dexie version history; to change the schema append a new version entry with an `upgrade()` function, bump `DB_VERSION`, and extend `migrateBackup()` in `src/domain/backup.ts` so older backup files still import.

## Deploy

GroomBook is a static site. Any static host works; it must serve `index.html` for unknown paths (SPA fallback) and must not cache `sw.js` aggressively.

### Vercel

1. Import the repository in Vercel.
2. Framework preset: **Vite**. Build command: `npm run build`. Output directory: `dist`.
3. Deploy. `vercel.json` in the repo already adds the SPA rewrite and a `no-cache` header for `sw.js`.

### Cloudflare Pages

1. Create a Pages project from the repository.
2. Build command: `npm run build`. Build output directory: `dist`. Environment variable `NODE_VERSION=20` (or newer).
3. Deploy. `public/_redirects` (copied into `dist/`) provides the SPA fallback.

HTTPS is required for installation and the service worker (both hosts provide it).

## Installing the app (for groomers)

**iPhone / iPad (Safari):** open the app link in Safari → tap the **Share** button → **Add to Home Screen** → **Add**. Open it from the new home-screen icon.

**Android (Chrome):** open the link in Chrome → tap **Install app** in GroomBook (or Chrome's menu ⋮ → **Install app** / **Add to Home screen**).

**Computer (Chrome / Edge):** click **Install app** in GroomBook's header, or the install icon in the address bar.

After the first load the app works without internet. When a new version is published, a "Update available — Reload" message appears.

## Privacy

No analytics, no trackers, no runtime network calls. The only outbound links are ones the groomer taps: `sms:`, `tel:`, `mailto:` and Google Maps for mobile appointments.
