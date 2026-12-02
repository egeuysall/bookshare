# Progress

Last updated 2026-11-26. "Browser" means Playwright driving installed Chrome against the local app, with real Clerk test sign-ins.

| Milestone | State | Verified |
| --- | --- | --- |
| M0 scaffold, shell, lint, Figma study | done | design-lint, screenshots |
| M1 schema, auth, audit, seed | done | Convex tests, authorization matrix |
| M2 listing, upload, ISBN, moderation | done, ISBN lookup button not clicked in a browser | browser (manual entry, photo, approve) |
| M3 catalog, search, book page | done; filter sheet, sorts and Load more not exercised by tests | browser (search, book page), load test, axe |
| M4 cart and holds | done; saved-for-later buttons not exercised in a browser | browser, Convex tests |
| M5 checkout, orders, state machine, notifications, email | done | browser, property tests, email snapshot; no real email sent |
| M6 fulfillment, tracker, pickup, crons | done | browser (ship, slots, wrong and right code), Convex tests for crons |
| M7 fund, rates, billing webhook | done in test mode only | signed local webhooks; no real Billing payment |
| M8 reviews | done | browser (blind publish), Convex tests |
| M9 sponsors, supporters | done in test mode; org plan checkout unverified | browser (webhook states) |
| M10 admin, reports, CSV | done; CSV import UI, report resolution, user limits form not clicked | Convex tests, screens render |
| M11 landing, legal, agent surface | done | markdown parity test, axe |
| M12 hardening | partial, see gaps | nine scenarios, axe, search load test, one backend review |

## Billing test, 2026-11-26

- A test subscription (One book, $5, development gateway, test card 4242) succeeded and Clerk shows it active.
- Webhooks reached the local app through `clerk webhooks listen`. They returned 503 because the signing secret is not set yet, so the live local ledger has not been credited.
- The four real events (Clerk retried each once) were replayed, with personal fields removed and a throwaway secret, through the real HTTP endpoint in an isolated test backend: exactly one $5.00 credit across repeats and new event ids. That temporary test was not kept.
- Later the signing secret was set and the failed events resent. All four returned 200 with Clerk's real signatures: one $5.00 `credit_clerk_billing` row, supporter active.
- Found then: the local Convex watcher stopped deploying after the folder rename, so billing fixes made after it were not running. Restarted; a real free-plan event from a temporary user was then recorded as `free_plan_ignored`.
- Not tested with real payments: failed charge, cancellation, renewal, sponsor (organization) checkout.

## Rerun on the current code, 2026-11-26 evening

- All 11 browser scenarios, the 6 public and layout tests, unit and Convex tests and design-lint pass. The only design metric flags are the count badges (12px by design).
- Scenario cleanup now removes only what the run created (`seed:rollbackSince`, `seed:removeTestListings`); the real $5 development payment survived. The run overwrites the webhook secret, which must be set again.
- A real ISBN was listed, ordered, shipped and confirmed delivered between test accounts.
- Landing shelves stay visible when empty.
- Rows above saying ISBN lookup was never clicked, no real Billing payment was made, and nine scenarios are outdated by this section.

## Gaps closed and first deploy, 2026-11-26 night

- Fees: each billing credit adds a `debit_fee` entry (estimate, 2.9% + 30 cents + 0.7%). Admins can record extra fees.
  The earlier $5 local payment has no fee entry.
- Per-IP limits in the Worker (600/min, uploads 30/min) plus 30 uploads/min per account. On the local Worker the
  upload limit returned 429. Convex calls go straight from the browser to Convex, so only per-account limits cover them.
- Photos go through the Worker into R2. There are no resized thumbnails. Files uploaded but never saved are not cleaned up.
- `DonationProvider` interface (src/lib/donations.ts), CI workflow (not run yet: nothing is pushed).
- Browser tests (24): CSV import, report resolution, admin limits and suspension, saved for later, R2 upload and its
  refusals, axe on signed-in pages. One ledger table needed keyboard access and was fixed.
- Checkout contention (`bun scripts/checkout-load.ts`, local): 24 buyers, 5 copies, 5 orders from 10 submits, 0 left.
  This checks correctness, not throughput.
- Frontend code review: 6 findings, all fixed (edit could relist claimed copies, double submit, stuck quantity,
  stuck sign-in loading, empty public profiles, stale search box). The fixes were not re-reviewed.
- Observed: a click made in the first moment after a signed-in catalog load did not navigate once in dev. The test
  now waits for the page to settle. Cause not found.
- Still no screen reader pass.
- Deployed Convex and the Worker. The Worker build was tested locally (pages, markdown, sitemap, signed-in upload).
  The live site returns 500 until the steps in BLOCKED.md are done, so the live pages are NOT verified.
