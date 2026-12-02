# Decisions

All dated 2026-11-26. Format: decision (options considered; reason).

## Changes requested by the owner during the build

- Icons are Hugeicons only, and far fewer of them (brief said lucide). Decorative icons, the logo mark, alert, toast and button icons were removed. design-lint now fails on lucide.
- Typeface is Poppins (was Inter). Chosen as a widely used geometric Google font with 400/500/600.
- Visual direction replaced the Figma study: kaibo's light tokens (near-black primary, neutral grays, hairlines, tight radii, lowercase text, underlined links) with Poppins, plus Sora-style colored cover shelves. Light only.
- This overrides these brief rules: sentence case (now lowercase by CSS; typed text, addresses and order numbers keep case), no gradients (shelves only), one primary button per view (main actions are primary, including each book card), a single blue accent, 64px landing hero, catalog filter sidebar (now category pills plus a Filters sheet), condition and language badges on cards (now one text line), grey 2:3 cover boxes (covers keep their shape), and Tailark hero and feature blocks (replaced by shelves and plain lists; Tailark footer, call to action, logo cloud, stats, testimonials and FAQ remain).
- Logo (owner request): a geometric "b", an upright bar plus a half disc, in `components/composed/logo.tsx` and `app/icon.svg`.
- Type (owner request): Poppins for headings, the wordmark and footer group headers; Inter for everything else.
- Footer (owner request): the footer wordmark and tagline rows were removed.
- Logo mark only in the header, no wordmark (owner request).
- Covers fill a uniform 2:3 tile (owner request; the brief said `object-contain`). The zoom view shows the whole photo. The import accepts only covers close to 2:3.
- Body text is Switzer from Fontshare's hosted stylesheet (replaces Inter). Headings stay Poppins.
- One footer (the Tailark one) on every page. App pages use the full header width; only single-form flows use a centred column.
- Count badges are red pills on the icon corner. 12px text there is the one exception to the 14px minimum.
- Filtering: category and subcategory pills with counts, one dropdown per filter on desktop, a bottom sheet on phones. Rating offers 3 and up or 4 and up, shown as stars. Stars appear on cards and book pages and stay empty until 3 published reviews.
- Clerk screens are renamed through localization, because the app name cannot be set on an unclaimed app.
- No book is hardcoded. `seed:run` imports popular English books per category from Open Library, keeps only editions Open Library marks English, and keeps only real covers.

## Environment

- Covers come from Google Books (alternatives: Open Library covers). `covers.openlibrary.org` is blocked by the NextDNS filter on this machine. The filter was left alone.
- Development uses a local anonymous Convex deployment and an accountless Clerk app. Clerk's forced organization selection was turned off; only sponsors need organizations.
- `cacheComponents` is off. Pages hold no server data, so the static/dynamic split added Suspense work with no gain.
- No path-based route protection in `proxy.ts` (Clerk deprecates `createRouteMatcher`). Every Convex function derives the user and checks ownership.
- Playwright runs on installed Google Chrome (no browser download). Signed-in screenshots are taken by Playwright, because Aside REPL sessions are incognito and cannot hold several signed-in users. Aside was used for the Figma study and public screens.

## Product and data

- Checkout never writes `awaiting_funding`. The brief conflicts with itself: the stage table moves there after `accepted`. Orders start `placed`; the cart warns about funds; acceptance moves to `awaiting_funding` or `packing`.
- A shipment is one giver, one method, one postage payer.
- Holding a copy decrements `quantityAvailable`; checkout turns the hold into the reservation.
- Catalog queries read up to 1000 index or search candidates, then filter and sort in memory so every sort works with every filter. Load more grows a URL page size. Revisit with an aggregate component past about 1000 live listings.
- The fund balance is cached in `fundTotals`, written only with ledger rows. Admin recomputes and compares the sum.
- `debit_postage` is always written with a release of the reservation. An actual cost above the available fund is refused.
- Pickup codes are an HMAC of shipment id and nonce, so the receiver can see them while only a hash is stored.
- Rate limits are per user. Convex mutations do not see IP addresses (see BLOCKED.md).
- Photos use Convex file storage with server-side type and size checks until Cloudflare Images is configured.
- Email without a Resend key is rendered and recorded as `test_mode_not_sent`.
- One email layout serves all events; the event supplies subject and body.
- Seed code is in `convex/seed.ts` (Convex requires it) and refuses to run without `ALLOW_SEED`.
- One-time and custom gifts are deferred: Clerk Billing only does subscriptions. No `DonationProvider` code was written, because an interface with no implementation would be an unused stub. A Stripe Payment Link is the likely later option.
- Postage: USPS Media Mail retail, 1 to 70 lb, effective 2026-10-04, from https://www.usps.com/business/prices/2026/m-media-mail-retail-and-comm.csv, looked up 2026-11-26.

## UI and components

- shadcn no longer ships `form` for this style. Forms use `Field` with react-hook-form or zod directly.
- Edits to `src/components/ui`: control heights of 44px (button, input, select, input group, command input); badge 24px/14px; button transition limited to colors; command input fill removed (looked disabled); Lucide swapped for Hugeicons; toast icons removed.
- Tailark free Mist blocks (`@tailark-oss`, radix). Token and copy changes, plus: block header removed (the app header is on every page); gradients, shadows and decorative illustrations removed; content passed as props. The paid pricing block was dropped because plans must come from Clerk's `PricingTable`.
- Catalog and book pages do not use Tailark. The app footer on app pages is composed from tokens; landing pages use the Tailark footer.
- Section spacing is 96/48 on desktop/mobile, the nearest grid steps to the measured 80/40.

## From the fresh-eyes backend review (all 12 fixed)

- Editing a listing applies the quantity change, so held and reserved copies are never recreated.
- Rejected listings return to review; restoring a withdrawn listing restores its earlier status.
- Forced moves release reservations; force-to-accepted works only from placed.
- A fund-paid postage entry is capped at twice the estimate. There is no admin override yet; raise it in code or reimburse by manual credit and outside payment.
- A new acceptance waits behind older shipments in the funding queue.
- Cancelling a problem shipment voids unpaid postage and returns it to the ledger as a manual credit. Paid reimbursements are not reversed.
- Suspended users read nothing; their listings are withdrawn and unaccepted orders cancelled.
- Cart limits apply to copies taken from saved lines.
- Uploads are claimed by their uploader and checked on use; unused ones are deleted daily.
- Older subscription webhooks are ignored. This relies on the event timestamp, which is unconfirmed against live Clerk payloads (see BLOCKED.md).
- Address deletion uses a per-order due date, and released reviews are found by an index, so neither job can starve.

## No demo catalog (owner decision, 2026-11-26)

- The Open Library import and its listings were removed. Imported books belonged to test accounts, so orders for them could never be fulfilled. Only books listed by signed-in people appear.
- ISBN lookup now also fetches the edition's cover from Google Books as a starting photo, owned by the person who looked it up.
- Browser tests create short-lived fixtures and clean up with `seed:removeTestListings`, which only touches test accounts.
- Email is never sent to reserved example domains.

## Cloudflare deploy (owner request, 2026-11-26)

- Host: Cloudflare Workers through OpenNext, at bookshare.egeuysal.com (no new domain bought).
- Photos: R2, uploaded through the Worker with the user's Clerk session, so no R2 keys exist. Type is checked from
  the file's first bytes. The "Cloudflare Images" product is not used; the owner asked for a bucket. ISBN covers
  and older photos stay in Convex storage.
- Markdown pages are generated into a module, since Workers have no filesystem.
- `scripts/deploy.sh` builds from a copy without `.env*`, because OpenNext bundles `.env.local`.
