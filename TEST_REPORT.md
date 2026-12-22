# GroomDue v1.1 — Test report

Run date: 12/22/2026 · Node 20.19.1 · Windows 10 · Chromium (Playwright 1.49.1)
Command: `npm run test:all` (typecheck → lint → unit + coverage → build → e2e on both projects). **Exit code 0.**

## Summary

| Check | Result |
|---|---|
| `npm run typecheck` | ✅ pass, 0 errors |
| `npm run lint` | ✅ pass, 0 problems |
| `npm test`: unit/component (Vitest) | ✅ **163 / 163 passed**, 15 files (90 from v1; 73 added: licensing, the refund/dispute/disabled-key matrix for activate and recheck, and the app-identity test) |
| Coverage, `src/domain` | ✅ **100 % lines**, 100 % functions, 96.6 % branches |
| Coverage, `src/license` | ✅ **99.6 % lines**, 98.1 % functions, 94.4 % branches |
| Coverage, `api/` | ✅ **100 % lines**, 100 % functions, 94.9 % branches (the 90 % line threshold in `vitest.config.ts` is enforced on all three areas together; each is above 90 % on its own) |
| `npm run build` | ✅ pass (no chunk-size warnings) |
| `npm run test:e2e`: desktop-chromium | ✅ **25 / 25 passed** (17 from v1, 8 new) |
| `npm run test:e2e`: mobile-pixel7 | ✅ **25 / 25 passed** (17 from v1, 8 new) |
| No console errors | ✅ every e2e test fails on any `console.error` or uncaught page error (`tests/e2e/fixtures.ts`), and none fired |
| Works offline after first load | ✅ `10-offline` (production build, real service worker) |
| Manifest valid, service worker active | ✅ `15-pwa` (both projects) |
| License activation, re-check, grace, revoked, demo, deactivate | ✅ `16-license` (8 tests per project, `/api/*` mocked with `page.route`, Gumroad never contacted) |
| axe: activation, blocking (grace expired, revoked) and demo screens | ✅ no serious or critical violations |
| No private key in the repository | ✅ unit test scans every tracked and unignored file (`license-token.test.ts`) |

## Unit and component tests (Vitest), all passing

**license-token.test.ts**

- ✅ activation token › signs and verifies a round trip
- ✅ activation token › rejects a tampered payload, tampered signature, wrong key and junk
- ✅ license state machine › has no token → unlicensed, even if marked revoked
- ✅ license state machine › is active up to and including recheckAfter
- ✅ license state machine › needs a recheck after recheckAfter, through graceUntil
- ✅ license state machine › expires after graceUntil
- ✅ license state machine › revoked wins over time
- ✅ license state machine › treats a clock set back more than a day as needs_recheck
- ✅ license state machine › does not let a rewound clock undo an expired grace period
- ✅ repository secrets › contains no private JWK
- ✅ repository secrets › the detector does catch a real private key

**license-api.test.ts**

- ✅ POST /api/activate › returns a signed token for a valid key and counts the use
- ✅ POST /api/activate › rejects: unknown key (404)
- ✅ POST /api/activate › rejects: success false
- ✅ POST /api/activate › rejects: refunded
- ✅ POST /api/activate › rejects: chargebacked
- ✅ POST /api/activate › rejects: open dispute
- ✅ POST /api/activate › rejects: Gumroad 500
- ✅ POST /api/activate › accepts a dispute the seller won
- ✅ POST /api/activate › reports a Gumroad timeout as gumroad_unavailable
- ✅ POST /api/activate › allows up to MAX_DEVICES, then refuses and gives the use back
- ✅ POST /api/activate › honours a custom MAX_DEVICES
- ✅ POST /api/activate › skips the decrement without an access token and logs a warning
- ✅ POST /api/activate › still reports the limit if the decrement fails
- ✅ POST /api/activate › rejects a bad body: not JSON
- ✅ POST /api/activate › rejects a bad body: short key
- ✅ POST /api/activate › rejects a bad body: bad device id
- ✅ POST /api/activate › rejects a bad body: long label
- ✅ POST /api/activate › rejects bodies over 2 KB, declared or actual
- ✅ POST /api/activate › only accepts the app origin (localhost outside production)
- ✅ POST /api/activate › refuses to run without its configuration, before touching Gumroad
- ✅ POST /api/recheck › returns a fresh token without counting a use
- ✅ POST /api/recheck › marks refunded purchases as revoked
- ✅ POST /api/recheck › passes on invalid and unavailable
- ✅ POST /api/recheck › rejects a forged token, another key, a bad body and missing config
- ✅ POST /api/deactivate › decrements the uses count
- ✅ POST /api/deactivate › says so when it cannot free the slot
- ✅ POST /api/deactivate › requires a matching token and configuration
- ✅ device slots (Gumroad uses count) › only activate increments; recheck never does; deactivate only decrements
- ✅ Gumroad says no: activate and recheck both refuse › refunded
- ✅ Gumroad says no: activate and recheck both refuse › chargebacked
- ✅ Gumroad says no: activate and recheck both refuse › disputed, not won
- ✅ Gumroad says no: activate and recheck both refuse › disputed, flags missing dispute_won
- ✅ Gumroad says no: activate and recheck both refuse › refunded and dispute won (refund still wins)
- ✅ Gumroad says no: activate and recheck both refuse › disabled key (404 with message)
- ✅ Gumroad says no: activate and recheck both refuse › disabled key (200, success false)
- ✅ Gumroad says no: activate and recheck both refuse › success but no purchase
- ✅ Gumroad says no: activate and recheck both refuse › still accepts a dispute the seller won, on both
- ✅ Gumroad says no: activate and recheck both refuse › never issues a token when Gumroad cannot be reached or answers badly

**pricing.test.ts**

- ✅ size bands › 0 lb -> small
- ✅ size bands › 19.9 lb -> small
- ✅ size bands › 20 lb -> medium
- ✅ size bands › 49.9 lb -> medium
- ✅ size bands › 50 lb -> large
- ✅ size bands › 89.9 lb -> large
- ✅ size bands › 90 lb -> xl
- ✅ size bands › 150 lb -> xl
- ✅ size bands › respects edited thresholds
- ✅ size bands › labels ranges
- ✅ service price › uses size price or flat price
- ✅ calculatePrice › base by weight for every boundary
- ✅ calculatePrice › uses size band when weight unknown, defaulting to small
- ✅ calculatePrice › coat short adds 0%
- ✅ calculatePrice › coat double adds 15%
- ✅ calculatePrice › coat curly adds 20%
- ✅ calculatePrice › coat long adds 10%
- ✅ calculatePrice › coat wire adds 10%
- ✅ calculatePrice › unknown coat type adds nothing
- ✅ calculatePrice › matting flat ($) mode for each level
- ✅ calculatePrice › matting percent (%) mode for each level, as % of base
- ✅ calculatePrice › adds add-ons (flat and size-based)
- ✅ calculatePrice › works with only add-ons and no base service
- ✅ calculatePrice › full example: traceable breakdown
- ✅ rounding › round to 0 (cents), 1 and 5 dollars
- ✅ rounding › rounding shows in breakdown
- ✅ rounding › surchargeAmount handles undefined

**rebook.test.ts**

- ✅ rebook › overdue pet appears with correct numbers
- ✅ rebook › due within next 7 days appears
- ✅ rebook › exactly 7 days ahead is included, 8 is not
- ✅ rebook › excluded when it has a future appointment
- ✅ rebook › booked appointment earlier today still counts as upcoming
- ✅ rebook › cancelled future appointment does not block
- ✅ rebook › snoozed until later is hidden; snooze in the past is ignored
- ✅ rebook › inactive and deleted pets are excluded
- ✅ rebook › pets with no completed groom do not appear
- ✅ rebook › uses the most recent completed groom
- ✅ rebook › list sorted by most overdue and filters ineligible
- ✅ rebook › nextUpcomingAppointment picks the earliest

**license-client.test.tsx**

- ✅ license client › creates one device id, stored in the database and mirrored
- ✅ license client › activates and becomes active; the raw key is kept only for re-checks
- ✅ license client › refuses tokens it cannot verify or that belong to another device
- ✅ license client › reports server, network and offline errors
- ✅ license client › a successful re-check returns the device to active
- ✅ license client › a failed re-check keeps the old token; revocation is remembered
- ✅ license client › notices a clock that was wound back
- ✅ license client › does nothing on re-check without a license
- ✅ license client › deactivates, keeping the device id
- ✅ license client › survives "delete all data" and stays out of backups
- ✅ license client › labels devices and masks keys
- ✅ demo mode › is a session flag that reloads the app
- ✅ demo mode › shows the banner and lets the app through without a license

**backup.test.ts**

- ✅ backup validation › accepts a valid file and counts records
- ✅ backup validation › rejects non-JSON
- ✅ backup validation › rejects foreign files
- ✅ backup validation › rejects old and too-new schema versions
- ✅ backup validation › rejects malformed records with a clear location
- ✅ backup validation › rejects duplicate ids
- ✅ backup validation › file name format
- ✅ merge › newer updatedAt wins, ties keep existing, new records added
- ✅ merge › merges whole table sets

**license-client.test.tsx**

- ✅ license screens › asks for a key, shows errors, then opens the app
- ✅ license screens › says when it is offline, and offers the demo and a backup of existing data
- ✅ license screens › re-checks silently when due
- ✅ license screens › keeps working when the silent re-check fails, and waits a day before retrying

**reports-search.test.ts**

- ✅ reports › summarizes a range
- ✅ reports › csv escapes
- ✅ search › by owner, pet, phone, breed

**license-client.test.tsx**

- ✅ license screens › blocks after the grace period, still exports, and Retry unlocks
- ✅ license screens › shows the revoked screen with support, and can start over
- ✅ license screens › works without buy and support settings
- ✅ license screens › Settings shows the masked key and deactivates after confirming

**format.test.ts**

- ✅ phone › normalizes to digits and strips US country code
- ✅ phone › validates 10 digits
- ✅ phone › formats US style, progressively
- ✅ currency › formats cents as USD
- ✅ currency › parses dollars to cents
- ✅ dates › formats MM/DD/YYYY and 12-hour time
- ✅ dates › handles empty and invalid values
- ✅ misc › formats durations, bytes, names, addresses

**vaccines.test.ts**

- ✅ vaccine record status › ok / expiring / expired with boundary at exactly alert days
- ✅ vaccine record status › alert days of 0 means only expiring on the day itself
- ✅ pet vaccine summary › ok when rabies valid
- ✅ pet vaccine summary › expiring
- ✅ pet vaccine summary › expired
- ✅ pet vaccine summary › missing rabies
- ✅ pet vaccine summary › newer rabies supersedes an expired one; deleted ignored
- ✅ pet vaccine summary › expired non-rabies vaccine beats missing rabies
- ✅ pet vaccine summary › other vaccines are distinguished by notes

**sms.test.ts**

- ✅ sms links › builds sms:NUMBER?&body= with E.164
- ✅ sms links › encodes special characters and emoji
- ✅ sms links › tel and mailto links
- ✅ sms links › E.164 edge cases
- ✅ templates › fills all placeholders
- ✅ templates › appointment template with several pets
- ✅ templates › missing values render empty, never {placeholder} or undefined
- ✅ templates › joinNames

**db.test.ts**

- ✅ db layer › opens at the current schema version
- ✅ db layer › initializes settings and starter services once
- ✅ db layer › keeps noShowCount consistent with status changes
- ✅ db layer › soft deletes, restores, cascades to pets and purges after 30 days

**appointments.test.ts**

- ✅ appointments › status transitions
- ✅ appointments › no-show delta
- ✅ appointments › overlaps ignore cancelled/no-show/self/deleted

**payments.test.ts**

- ✅ payments › sums lines in integer cents (no float drift)
- ✅ payments › applies discount and tip
- ✅ payments › tip presets on post-discount amount
- ✅ payments › is never negative

**components.test.tsx**

- ✅ components › price breakdown shows every traceable line
- ✅ components › status and vaccine chips use text, not just color
- ✅ components › phone input formats as you type and emits digits

**identity.test.ts**

- ✅ app identity › shows the new name
- ✅ app identity › keeps the identifiers that existing installs depend on
- ✅ app identity › does not derive the default business name from the app name

## End-to-end tests (Playwright), all passing on both projects

Both projects run against the production build served by `vite preview`. `desktop-chromium` is a 1440×900 Chromium window; `mobile-pixel7` uses Playwright's Pixel 7 device (touch, mobile UA).

| # | Spec | Test | desktop-chromium | mobile-pixel7 |
|---|---|---|---|---|
| 01 | `01-first-run.spec.ts` | first run: empty state → owner with two pets → rabies vaccine → status chips | ✅ | ✅ |
| 02 | `02-appointment-checkout.spec.ts` | book two pets → estimate matches calculator → check in → notes, photos, acknowledgment → checkout 20% tip cash → receipt PDF | ✅ | ✅ |
| 03 | `03-book-next.spec.ts` | completing an appointment offers "Book next" at the rebook interval | ✅ | ✅ |
| 04 | `04-rebook.spec.ts` | rebook list shows overdue pets with a correct sms: link; snooze hides until next week | ✅ | ✅ |
| 05 | `05-vaccines.spec.ts` | vaccines screen lists expired, expiring and missing-rabies pets | ✅ | ✅ |
| 06 | `06-no-show.spec.ts` | no-show increments the owner count and reverting decrements it | ✅ | ✅ |
| 07 | `07-calendar.spec.ts` | calendar day and week views show appointments; mobile visit has a Maps link | ✅ | ✅ |
| 08 | `08-reports.spec.ts` | report totals equal the sum of seeded payments in the range | ✅ | ✅ |
| 09 | `09-backup.spec.ts` | backup round trip is lossless; corrupted import changes nothing | ✅ | ✅ |
| 09 | `09-backup.spec.ts` | merge import keeps newer records | ✅ | ✅ |
| 10 | `10-offline.spec.ts` | works fully offline after the first load | ✅ | ✅ |
| 11 | `11-soft-delete.spec.ts` | soft delete and restore from Recently deleted | ✅ | ✅ |
| 12 | `12-settings.spec.ts` | template and size band changes flow into the sms body and calculator | ✅ | ✅ |
| 13 | `13-responsive.spec.ts` | every main screen fits without horizontal scroll | ✅ | ✅ |
| 14 | `14-a11y.spec.ts` | no serious or critical axe violations on main screens (empty) | ✅ | ✅ |
| 14 | `14-a11y.spec.ts` | no serious or critical axe violations on main screens (with data) | ✅ | ✅ |
| 15 | `15-pwa.spec.ts` | manifest is valid and the service worker is active | ✅ | ✅ |
| 16 | `16-license.spec.ts` | Settings shows the masked key; deactivating returns to activation | ✅ | ✅ |
| 16 | `16-license.spec.ts` | blocking screens › past the grace period and offline: blocked, can export, Retry unlocks when online | ✅ | ✅ |
| 16 | `16-license.spec.ts` | new visitor › demo mode is separate, resets on reload and cannot back up | ✅ | ✅ |
| 16 | `16-license.spec.ts` | new visitor › device limit is explained | ✅ | ✅ |
| 16 | `16-license.spec.ts` | new visitor › first open shows activation and the app cannot be reached by URL | ✅ | ✅ |
| 16 | `16-license.spec.ts` | new visitor › wrong key → friendly error; right key → app opens and keeps working offline | ✅ | ✅ |
| 16 | `16-license.spec.ts` | refunded license › is blocked but can still export and contact support | ✅ | ✅ |
| 16 | `16-license.spec.ts` | token due for a re-check › is refreshed silently while the app keeps working | ✅ | ✅ |

Spec 16 (`16-license`) is new in v1.1. Spec 15 (`15-pwa`) and the second test in 09 and 14 go beyond the 14 tests listed in §8.2. They cover the manifest and service-worker check from §8.3, merge import, and axe on an empty database.

## Manual checks (§8.3)

- `npm run build && npm run preview`: the app is served from `http://localhost:4173` and works. The e2e suite runs against exactly this.
- Manifest valid: name and short name "GroomDue", `display: standalone`, `start_url: /`, theme colour, 192/512 PNG icons and a 512 maskable icon. All icons are served as `image/png`, as checked by `15-pwa`.
- Service worker reaches `activated`, as checked by `15-pwa`. With the network off, the app reloads and full CRUD works, as checked by `10-offline`.
- I reviewed the screenshots by eye. The review led to four layout fixes, listed below.

## Screenshots

Spec 13 regenerates these on every e2e run; they are not committed to git, so run `npm run test:e2e` to create them. Each folder has 18 screens: `today`, `calendar-day`, `calendar-week`, `clients`, `owner-detail`, `pet-profile`, `appointment-new`, `appointment-detail`, `rebook`, `vaccines`, `pricing`, `services`, `reports`, `forms`, `backup`, `settings`, `recently-deleted`, `more`.

- `screenshots/360x800/*.png` (small phone, desktop project)
- `screenshots/1440x900/*.png` (desktop)
- `screenshots/390x844/*.png` (Pixel 7 project)
- `screenshots/768x1024/*.png` (tablet, Pixel 7 project)

Fixes made after reviewing the screenshots (code changes, not test changes):
1. On desktop, the content column was offset under the sidebar. Fixed by changing the main padding to `md:pl-60` and centring the inner container.
2. At 360 px the matting surcharge selects on Services & pricing were clipped. Fixed with a one-column grid below `sm`.
3. Service cards on narrow screens squashed their action buttons. Fixed with `shrink-0` on the buttons.
4. Report section headings had no spacing. Fixed the spacing in `SectionTitle`.

## Failures found during development, and what was wrong

**The code was wrong, so I fixed the code:**
- `01-first-run`: `getByLabel('Name', { exact: true })` failed because the required-field asterisk was inside the `<label>`, which made the accessible name "Name *". I moved the asterisk outside the label in `Field` (`src/components/ui.tsx`), so the field is now announced cleanly.
- `14-a11y`: axe reported serious `definition-list` / `dlitem` violations in the price breakdown, which had wrapper `<div>`s inside `<dl>`. I removed the wrappers in `PriceBreakdown.tsx`.
- `13-responsive`: the screenshot review found the four layout issues listed above.

**The test was wrong, so I fixed the test:**
- `tests/unit/sms.test.ts › missing values render empty`: the test expected `"Hi, - !"`. The template tidy step deliberately removes the space before punctuation, as documented in DECISIONS #21, so the correct output is `"Hi, -!"`.
- `tests/unit/components.test.tsx › price breakdown`: the test expected a $110 total. The arithmetic in the test was wrong: base plus coat plus add-on is $115, which the code shows.
- `15-pwa`: the test read `registration.active.state` right after `navigator.serviceWorker.ready`. `ready` can resolve while the worker is still `activating`, so the test failed on both projects in one full run. The test now waits until the state is `activated`, which is a timing fix in the test only.
- Several e2e locators matched more than one element under Playwright's strict mode, for example "Book" matching "Rebook", or a pet name also appearing inside an owner card. I made these locators exact or scoped them. The app behaviour was correct.

## v1.1: license activation

**Which existing tests changed.** No spec body was edited. `tests/e2e/fixtures.ts` now activates the device before every test: a throwaway key pair signs a token, which an init script puts in `localStorage` on the first load. Tests that need an unlicensed browser opt out with `test.use({ licensed: false })`. Every spec that ran in v1 passes unchanged on both projects. `playwright.config.ts` now builds into `dist-e2e` with that throwaway public key (so a bundle holding a test key can never be deployed from `dist`) and no longer reuses an already running preview server, because a server built with another key would break activation.

**What `16-license` covers (both projects).**

1. First open shows activation on `/`, `/clients`, `/settings`, `/backup`, `/calendar`; the app shell (`main#main`) is never rendered. axe passes.
2. Wrong key → friendly message; right key → app opens (Settings on first run); with the network off the app still loads and reloads.
3. Device limit message.
4. Token older than 30 days + online → silent re-check refreshes the stored token; the app never blocks.
5. Token older than 60 days + offline → blocking screen; Export backup downloads a file; Retry offline explains it; online + Retry unlocks. axe passes.
6. Refunded license → blocking screen with Export backup and a `mailto:` support link. axe passes.
7. Demo: 12 demo clients and the banner; a client added in the demo is gone after reload; the real database still holds exactly its one real record; backup export and import are disabled; the banner's Activate leads to the activation screen. axe passes on two demo screens.
8. Settings → License shows the masked key (`••••-9876`) and never the full key; Deactivate asks for confirmation (mentioning backup) and returns to activation, also after a reload.

**Unit tests added (60).** `license-token` (token round trip, tampered payload and signature, wrong key, junk; every state-machine transition and boundary including clock set back and grace expiry; no private JWK in the repository), `license-api` (28 cases with Gumroad mocked, including one that pins the device-slot rule (only `activate` increments the uses count, re-checks send `increment_uses_count=false`, deactivate only decrements with `PUT` and `access_token`, `product_id`, `license_key`): valid key, 404, refunded, chargebacked, disputed won/lost, device limit with decrement, decrement skipped without an access token, timeout, bad body, oversized body, wrong origin, missing configuration, recheck, deactivate), `license-client` (21 cases: storage, activation, re-check, revocation, backup and delete-all interaction, demo mode, all screens).

**Found by the new tests and fixed in the code.**
- `16-license`: after activating, the app opened Today instead of Settings, because first-run detection checked for an empty business name but the default is "My Grooming". It now checks that the profile was never filled in.
- `license-client`: a license read that overlapped a re-check could write back the old token over the new one. License reads and writes are now serialized (`src/license/license.ts`).

**Test was wrong, fixed in the test.**
- `license-client`: the test reset its database with `db.delete()`, which closed the shared connection while earlier async work was still running (`DatabaseClosedError`). It now clears the tables.
- `license-client`: the test pressed "Retry" a second time while the button still read "Checking…". It now waits for the button.

**Screenshots** (not committed; `npm run test:e2e` regenerates them): `screenshots/license/activation-*.png`, `demo-today-*.png`, `grace-expired-*.png`, `revoked-*.png`, at desktop 1440×900 and Pixel 7 (412×839).

**Gumroad calls checked against the official docs (gumroad.com/api, 12/22/2026):** `POST /v2/licenses/verify` takes `product_id`, `license_key`, `increment_uses_count`; `PUT /v2/licenses/decrement_uses_count` takes `access_token`, `product_id`, `license_key`. The code sends exactly these. This replaces the earlier caveat about the decrement endpoint.

**Limits of this testing.** Gumroad was never contacted: its answers are mocked, taken from the API documentation. Nothing was tested against a real Vercel deployment (the functions run under Vitest as plain functions), so the first real purchase on a deployed copy is the final check. Vercel's handling of the `.js` import extensions and the named `POST` exports follows its documentation but was not run here.

**Rename to GroomDue.** The visible name changed; `tests/unit/identity.test.ts` pins what must not change (`APP_SLUG`, database name, backup format and file names, `gb-*` localStorage keys, default business name), so existing data, backups and licenses keep working. The e2e assertions on the visible name (manifest, activation heading, backup error text) were updated to the new name; nothing else in the tests changed.

## Known limitations

- **One device per copy of the data.** There is no sync. Data lives in this browser's IndexedDB, and moving to another device requires a backup file. Clearing site data, or iOS evicting storage from an uninstalled web app, loses data unless persistent storage was granted or a backup exists. The app asks for persistent storage and warns about it.
- **Chromium only in automated tests.** Safari, iOS Safari and Firefox were not covered. On iOS, `sms:` links, the install flow (Share → Add to Home Screen) and storage persistence behave differently and need checking by hand on a real device.
- **`sms:` and `tel:` links open the device's apps.** Nothing is sent automatically, which is intentional for v1. On a desktop without a messaging app, the links do nothing.
- **PDF text is Latin-1 only.** jsPDF's built-in fonts cannot render emoji or non-Latin scripts. Smart punctuation is replaced and emoji are dropped (DECISIONS #37).
- **Time zone.** All dates use the device clock. `settings.timezone` is stored but not applied (DECISIONS #2).
- **Photos removed with "Delete forever"** can leave orphaned photo blobs until "Delete all data" is run (DECISIONS #6).
- **Install prompt.** The install button relies on `beforeinstallprompt`, which only Chromium browsers fire. Other browsers fall back to written instructions.
- **Coverage scope.** The 90 % line threshold applies to `src/domain`, `src/license` and `api/`. The rest of the UI is covered by component and e2e tests, not by a line-coverage number.
- **Licensing is a casual-sharing gate**, not copy protection (see README, "Honest limits").

## Raw output

- Full log of the last run: `test-all.log`
- Playwright JSON results: `test-results/e2e-results.json`. HTML report: `playwright-report/`, open it with `npx playwright show-report`.
- Coverage report: `coverage/`
