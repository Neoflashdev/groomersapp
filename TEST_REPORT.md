# GroomBook v1 — Test report

Run date: 12/21/2026 · Node 20.19.1 · Windows 10 · Chromium (Playwright 1.49.1)
Command: `npm run test:all` (typecheck → lint → unit + coverage → build → e2e on both projects). **Exit code 0.**

## Summary

| Check | Result |
|---|---|
| `npm run typecheck` | ✅ pass, 0 errors |
| `npm run lint` | ✅ pass, 0 problems |
| `npm test`: unit/component (Vitest) | ✅ **90 / 90 passed**, 11 files |
| Coverage, `src/domain` | ✅ **100 % lines**, 100 % statements, 100 % functions, 96.6 % branches (threshold: 90 % lines, enforced in `vitest.config.ts`) |
| `npm run build` | ✅ pass (no chunk-size warnings) |
| `npm run test:e2e`: desktop-chromium | ✅ **17 / 17 passed** |
| `npm run test:e2e`: mobile-pixel7 | ✅ **17 / 17 passed** |
| No console errors | ✅ every e2e test fails on any `console.error` or uncaught page error (`tests/e2e/fixtures.ts`), and none fired |
| Works offline after first load | ✅ `10-offline` (production build, real service worker) |
| Manifest valid, service worker active | ✅ `15-pwa` (both projects) |

## Unit and component tests (Vitest), all passing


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

**reports-search.test.ts**

- ✅ reports › summarizes a range
- ✅ reports › csv escapes
- ✅ search › by owner, pet, phone, breed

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

**format.test.ts**

- ✅ phone › normalizes to digits and strips US country code
- ✅ phone › validates 10 digits
- ✅ phone › formats US style, progressively
- ✅ currency › formats cents as USD
- ✅ currency › parses dollars to cents
- ✅ dates › formats MM/DD/YYYY and 12-hour time
- ✅ dates › handles empty and invalid values
- ✅ misc › formats durations, bytes, names, addresses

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

**payments.test.ts**

- ✅ payments › sums lines in integer cents (no float drift)
- ✅ payments › applies discount and tip
- ✅ payments › tip presets on post-discount amount
- ✅ payments › is never negative

**appointments.test.ts**

- ✅ appointments › status transitions
- ✅ appointments › no-show delta
- ✅ appointments › overlaps ignore cancelled/no-show/self/deleted

**components.test.tsx**

- ✅ components › price breakdown shows every traceable line
- ✅ components › status and vaccine chips use text, not just color
- ✅ components › phone input formats as you type and emits digits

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

Spec 15 (`15-pwa`) and the second test in 09 and 14 go beyond the 14 tests listed in §8.2. They cover the manifest and service-worker check from §8.3, merge import, and axe on an empty database.

## Manual checks (§8.3)

- `npm run build && npm run preview`: the app is served from `http://localhost:4173` and works. The e2e suite runs against exactly this.
- Manifest valid: name and short name "GroomBook", `display: standalone`, `start_url: /`, theme colour, 192/512 PNG icons and a 512 maskable icon. All icons are served as `image/png`, as checked by `15-pwa`.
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

## Known limitations

- **One device only.** There is no sync. Data lives in this browser's IndexedDB, and moving to another device requires a backup file. Clearing site data, or iOS evicting storage from an uninstalled web app, loses data unless persistent storage was granted or a backup exists. The app asks for persistent storage and warns about it.
- **Chromium only in automated tests.** Safari, iOS Safari and Firefox were not covered. On iOS, `sms:` links, the install flow (Share → Add to Home Screen) and storage persistence behave differently and need checking by hand on a real device.
- **`sms:` and `tel:` links open the device's apps.** Nothing is sent automatically, which is intentional for v1. On a desktop without a messaging app, the links do nothing.
- **PDF text is Latin-1 only.** jsPDF's built-in fonts cannot render emoji or non-Latin scripts. Smart punctuation is replaced and emoji are dropped (DECISIONS #37).
- **Time zone.** All dates use the device clock. `settings.timezone` is stored but not applied (DECISIONS #2).
- **Photos removed with "Delete forever"** can leave orphaned photo blobs until "Delete all data" is run (DECISIONS #6).
- **Install prompt.** The install button relies on `beforeinstallprompt`, which only Chromium browsers fire. Other browsers fall back to written instructions.
- **Coverage scope.** The 90 % threshold applies to `src/domain`, as the spec asks. UI code is covered by the component tests and the e2e suite, not by a line-coverage number.

## Raw output

- Full log of the last run: `test-all.log`
- Playwright JSON results: `test-results/e2e-results.json`. HTML report: `playwright-report/`, open it with `npx playwright show-report`.
- Coverage report: `coverage/`
