# Decisions & assumptions

Choices made where the spec was silent or ambiguous. Each is the simplest option that fits the spec.

## Data

1. **Money is stored as integer cents** (`priceBySize`, `flatPrice`, payment lines, discount, tip, total, flat matting surcharges). The spec says "USD"; cents avoid float errors and satisfy "currency math in integer cents".
2. **Date-only fields** (`birthDate`, `dateGiven`, `expiresOn`, `snoozedUntil`) are `YYYY-MM-DD` local dates; timestamps are ISO strings. All "today" logic uses the device clock. `settings.timezone` is recorded (default from the browser) but not used to shift times — a solo groomer's device is in their own time zone.
3. **Extra fields added**: `pet.snoozedUntil` (needed for "Snooze 1 week"), `appointment.plannedPets` (per-pet base service, add-ons and coat condition, so the estimate and checkout can be rebuilt; `plannedServiceIds` is still kept as a flat list), `appointment.reminderSentAt`, `photo.mime` (signatures are PNG, photos JPEG), `settings.roundTo`, `settings.ackTemplates`, `settings.defaultAppointmentMinutes`, `settings.persistRequested`, `pet.sex` includes `unknown`.
4. **Settings and photos also carry `createdAt/updatedAt/deletedAt`** so the merge rule works uniformly. Settings use the fixed id `settings`.
5. **`noShowCount` is stored** on the owner and updated in the same transaction as the status change (+1 entering `no_show`, −1 leaving it, never below 0).
6. **Soft delete** applies to owners, pets, vaccines, services, appointments and payments (the "Recently deleted" screen covers these). Groom notes, acknowledgments and photos are only removed by "Delete all data". Purge of items deleted >30 days ago runs on every app start. "Delete forever" removes the record only; orphaned photos stay until "Delete all data" (kept simple and safe).
7. **Deleting an owner** offers "Delete client only" or "Delete client and pets" (same timestamp, so both can be restored).
8. **Owner phone is required** (10 digits) because reminders depend on it; email/emergency phone are validated only if filled in. An 11-digit number starting with 1 is accepted and the 1 stripped.
9. **First run** creates default settings and a starter price list (Full groom, Bath & tidy, Puppy intro, five add-ons). "Delete all data" recreates these defaults so the calculator is never empty.

## Business rules

10. **Size bands**: thresholds are exclusive upper bounds — small < 20, medium 20–49.9, large 50–89.9, XL ≥ 90 (editable). Unknown weight falls back to a chosen size band (calculator) or Small (appointments).
11. **Pricing**: `coatAdj = round(base × percent)`, matting `%` mode is % of base; add-ons use size price when defined. The rounding difference is shown as its own "Rounding" line so every number is traceable. Rounding setting: 0 (exact cents), 1 or 5 dollars; default $1.
12. **Vaccine status priority** per pet: expired > missing rabies > expiring > ok. Only the newest record of each type counts (a renewed rabies supersedes the old one; "other" types are distinguished by their notes). Expiring = 0…`vaccineAlertDays` days left inclusive; the expiry day itself still counts as valid.
13. **Rebook**: next due = start of the day of the last completed groom + interval. "Future appointment" means booked/checked-in from the start of today. Snooze sets `snoozedUntil = today + 7`; the pet reappears on that date. Weeks overdue are whole weeks (floor); under a week shows days.
14. **Book next** uses the shortest rebook interval among the appointment's pets and keeps the same start time, pets and services; last groom's style/blade are copied into notes.
15. **Status transitions**: booked → checked_in → completed; booked/checked_in → no_show/cancelled; no_show/cancelled → booked (revert); completed → checked_in (reopen, with confirmation). The appointment Edit button is hidden once completed (reopen first).
16. **Completing** requires a groom note per pet and saves the payment in the same step ("Complete & save payment"). Re-completing a reopened appointment updates the existing payment.
17. **Payments**: total = sum(lines) − discount + tip. Discount is capped at the subtotal, negatives are clamped, so the total is never negative. Tip % is applied to the post-discount amount.
18. **Reports**: "Revenue" = collected minus tips (i.e. services after discounts); payments are counted by `paidAt`, grooms/no-shows by appointment start. Average ticket = collected ÷ number of payments.
19. **Overlap warning** ignores cancelled and no-show appointments.

## SMS / links

20. `sms:+1NUMBER?&body=ENCODED` works on both iOS and Android (documented in `src/domain/sms.ts`). Bodies are `encodeURIComponent`-encoded (handles `&`, `#`, newlines, emoji).
21. Unknown or missing placeholders become empty text, and leftover double spaces / spaces before punctuation are tidied.

## Photos

22. Compression: longest side 1280 px, JPEG 0.8 via canvas (re-encoding drops EXIF; browsers apply EXIF orientation on decode). Thumbnails load the blob only when scrolled into view (IntersectionObserver). Storage warning above 80 % of quota on Today and Settings.
23. Signatures are stored as PNG blobs in the `photos` table.
24. Demo-data photos are simple drawn placeholder pictures (no external assets).

## Backup

25. Backup JSON = `{ format: "groombook-backup", schemaVersion, appVersion, exportedAt, tables: {…, photos: [{…meta, data: base64}]}}`. Files with another `format`, `schemaVersion < 1` ("old") or `> current` ("newer") are rejected with a clear message; duplicate ids are rejected.
26. Import runs in a single IndexedDB transaction, so a failure changes nothing. Merge: newer `updatedAt` wins, ties keep local data. Replace asks for confirmation.
27. "Load demo data" **replaces** all data (asks for confirmation when data exists) so demo records never mix with real ones.

## PWA

28. `registerType: 'prompt'` with `clientsClaim` so the first install controls the page immediately, while later updates wait for the user's "Reload" tap. App shell, icons and manifest are precached; SPA navigations fall back to `index.html`.
29. Persistent storage is requested after the first client / pet / appointment is saved (once), and can be requested again from Today's banner or Settings.
30. Icons are generated by `scripts/gen-icons.mjs` (no binary tooling needed).

## UI

31. Sidebar from 768 px (tablet) up; bottom tabs below. Calendar week view is a 7-column grid from 1024 px, stacked days below. Global search: header button or Ctrl/⌘+K.
32. Theme: light/dark/system, applied before first paint via a small inline script reading `localStorage` (mirrors the setting).
33. The "Book next" banner is shown on every completed appointment (not just right after completion) as a convenient shortcut.

## Testing

34. E2E tests run against the production build (`vite preview`) so the service worker and offline mode are real. Browser and Node use the same system time zone so tests can compute expected values from `buildDemoData(now)` (deterministic seeded PRNG).
35. The responsive test uses 360×800 and 1440×900 in the desktop project and 390×844 and 768×1024 in the Pixel 7 project, so all four listed sizes are covered.
36. `@axe-core/playwright` is pinned to 4.10.1 with an npm `overrides` entry so it uses the same `playwright-core` (1.49.1) as `@playwright/test`.
37. jsPDF's built-in fonts only cover Latin-1, so PDF text replaces smart punctuation and drops emoji.
