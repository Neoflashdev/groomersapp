# GroomDue

An offline-first Progressive Web App for solo and mobile dog groomers in the USA.

GroomDue is a pet-first record book and rebooking tool:

- Owners with many pets; full pet profiles with groom history (style, blade, coat condition, before/after photos)
- Rabies / vaccine expiry tracking with alerts
- "Due to rebook" list with one-tap reminder texts sent from the groomer's own phone (`sms:` links, no SMS cost)
- Price calculator (size + coat + matting + add-ons) with a traceable breakdown
- Calendar (day/week), check-in → groom notes → checkout with tips, receipts, income reports
- Matting/behavior acknowledgments with photos and an on-screen owner signature
- Printable PDFs: receipts, intake form, grooming release/consent
- Full JSON backup/restore (including photos)

**There is no cloud and no login.** All business data stays on the device in IndexedDB, and the app works fully offline after the first load. The only server code is a small license check (see [License activation](#license-activation-gumroad)); it never sees client data.

The app name lives in one place: `src/config.ts` (`APP_NAME`), plus the PWA manifest strings in `vite.config.ts` and the `<title>` in `index.html`.

Internally some identifiers still say `groombook` on purpose, so existing installs keep their data and licenses after the rename from GroomBook: `APP_SLUG` and the IndexedDB database names (`groombook`, `groombook-demo`), the `gb-*` localStorage keys, and the backup file format and file names (`groombook-backup`). Do not change them.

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
| `npm run test:coverage` | Unit tests with coverage for `src/domain`, `src/license` and `api` (fails under 90 % lines) |
| `npm run test:e2e` | Playwright on desktop Chromium and Pixel 7 (builds into `dist-e2e` with a throwaway license key and starts `vite preview` itself) |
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
  license/      activation screen, license state machine, demo mode, token verification
api/            Vercel serverless functions: activate, recheck, deactivate (Gumroad license check)
tests/
  unit/         Vitest tests (domain logic, DB layer, components)
  e2e/          Playwright specs
  fixtures/     test images
```

Money is stored as integer cents everywhere. See `DECISIONS.md` for all design decisions.

## Data model & migrations

`src/db/schema.ts` holds the Zod schemas and `DB_VERSION` (currently 1). `src/db/migrations.ts` holds the Dexie version history; to change the schema append a new version entry with an `upgrade()` function, bump `DB_VERSION`, and extend `migrateBackup()` in `src/domain/backup.ts` so older backup files still import.

## License activation (Gumroad)

The public app link is not free to use. On first open GroomDue shows an activation screen; a buyer enters the **Gumroad license key** from their receipt once, and from then on the app works fully offline as before. "Try the demo" lets anyone look around first, with fake data in a separate database.

How it works:

- The browser never talks to Gumroad. It calls three Vercel functions in `api/`: `activate`, `recheck` and `deactivate`.
- `activate` verifies the key with Gumroad (`POST /v2/licenses/verify`), rejects refunded, charged-back or lost-dispute purchases, enforces the device limit, and returns a **signed token** (ECDSA P-256 / ES256, WebCrypto). Gumroad's `uses` count is the device counter, so there is no database.
- The app embeds only the **public** key and checks the token's signature offline. The token carries a SHA-256 hash of the key, the device id, the buyer's email and two dates: re-check after 30 days, grace until 60 days.
- Re-checks happen silently when online (at most once per start and once per 24 h while open). If a device is offline for more than 60 days past its last check, a screen asks it to connect once. A refunded purchase shows a blocking screen. **Both blocking screens still offer "Export backup" and a support link: nobody is locked out of their own records.**
- Settings → License shows the masked key, email and device, and has "Deactivate this device".

### Set it up (step by step)

1. **Gumroad product.** In the product's settings, turn on **Generate a unique license key per sale**. Copy the **product ID** (Content tab, license key block, or `id` from `GET /v2/products`). Optional but recommended: create an access token (Gumroad → Settings → Advanced → Applications → Generate access token) so the app can free device slots.
2. **Make the signing keys.** Run `node scripts/gen-license-keys.mjs`. It prints a private and a public JWK and writes nothing to disk.
3. **Public key.** Paste the public JWK into `COMMITTED_KEY` in `src/license/publicKey.ts` and commit it (it is public). Until you do this, activation always fails with "could not verify".
4. **Vercel environment variables** (Project → Settings → Environment Variables; see `.env.example`):

   | Name | Where | Purpose |
   | --- | --- | --- |
   | `GUMROAD_PRODUCT_ID` | server | product to verify keys against |
   | `GUMROAD_ACCESS_TOKEN` | server, optional | decrement uses on device limit / deactivate |
   | `LICENSE_SIGNING_PRIVATE_KEY` | server | ES256 private JWK, one line of JSON. Never commit it |
   | `MAX_DEVICES` | server, optional (default 3) | devices per key |
   | `APP_ORIGIN` | server | allowed `Origin` for the API, e.g. `https://your-app.vercel.app` (no trailing slash) |
   | `VITE_BUY_URL` | client | Gumroad product link |
   | `VITE_SUPPORT_EMAIL` | client | support link on blocking screens |

5. **Redeploy** (the `VITE_` values are baked in at build time). Test with a real purchase (Gumroad lets you buy your own product, or use a 100 %-off offer code).

Notes:

- `npm run dev` (Vite only) does not serve `/api`, so activation cannot succeed there; use the demo, or run `vercel dev`. Outside production the API also accepts `http://localhost` origins.
- License checks need Vercel (or another host that runs the `api/` functions). Cloudflare Pages alone will not do.
- Preview deployments have a different origin than `APP_ORIGIN`, so activation is refused there on purpose.
- A device that is reactivated (for example after its browser data was cleared) uses another device slot. "Deactivate this device" frees one; so does support, by decrementing the use count in Gumroad.

### Honest limits

A client-side PWA can be modified by a determined technical person, and this gate does not try to prevent that (no obfuscation). It stops casual link sharing and key sharing beyond the device limit, which is the goal. Also: with no database, a person with a valid key could free slots by calling `deactivate` repeatedly, and an offline device keeps working until its 60-day grace ends.

## Deploy

GroomDue is a static site. Any static host works; it must serve `index.html` for unknown paths (SPA fallback) and must not cache `sw.js` aggressively.

### Vercel

1. Import the repository in Vercel (the `api/` folder becomes serverless functions; see License activation above for the environment variables).
2. Framework preset: **Vite**. Build command: `npm run build`. Output directory: `dist`.
3. Deploy. `vercel.json` in the repo already adds the SPA rewrite and a `no-cache` header for `sw.js`.

### Cloudflare Pages (no license checks)

The `api/` functions only run on Vercel, so on Cloudflare Pages the activation screen could not activate anyone. Use it only for a copy that does not need licensing.

1. Create a Pages project from the repository.
2. Build command: `npm run build`. Build output directory: `dist`. Environment variable `NODE_VERSION=20` (or newer).
3. Deploy. `public/_redirects` (copied into `dist/`) provides the SPA fallback.

HTTPS is required for installation and the service worker (both hosts provide it).

## Installing the app (for groomers)

**iPhone / iPad (Safari):** open the app link in Safari → tap the **Share** button → **Add to Home Screen** → **Add**. Open it from the new home-screen icon.

**Android (Chrome):** open the link in Chrome → tap **Install app** in GroomDue (or Chrome's menu ⋮ → **Install app** / **Add to Home screen**).

**Computer (Chrome / Edge):** click **Install app** in GroomDue's header, or the install icon in the address bar.

After the first load the app works without internet. When a new version is published, a "Update available — Reload" message appears.

## Privacy

No analytics, no trackers. The only network calls are the license check (`/api/activate`, `/api/recheck`, `/api/deactivate` on the app's own origin, which send the license key, a random device id and a device label such as "iPhone", never client data) and links the groomer taps: `sms:`, `tel:`, `mailto:` and Google Maps for mobile appointments.
