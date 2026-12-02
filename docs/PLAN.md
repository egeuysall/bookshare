# Plan

Source of truth: the "Book platform: build prompt v2" brief. Name constant: `bookshare` (`src/config.ts`).

## Milestones

M0 scaffold, tokens, design-lint, shell, Figma study. M1 schema, validators, auth, audit, seed. M2 listing, photos, ISBN, moderation. M3 catalog, search, book page. M4 cart and holds. M5 checkout, orders, state machine, notifications, emails. M6 fulfillment, tracker, pickup, crons. M7 fund, postage, billing webhooks. M8 reviews. M9 sponsors, supporters. M10 admin, reports, CSV. M11 landing, static, legal, agent surface. M12 hardening.

## File tree

```
src/app            routes (see page map)
src/components/ui  shadcn only
src/components/composed  tracker, stars, book card, states
src/components/landing   Tailark blocks
src/lib            client and shared helpers
src/schema         zod schemas and pure domain logic (state machine, fund, limits)
src/emails         React Email templates
convex/            schema, functions, crons, http webhooks
content/           legal and help copy
seed/ scripts/ tests/ e2e/ docs/
```

Pure rules live in `src/schema` so Convex, forms and property tests share one implementation.

## Schema

Tables: users, addresses, organizations, books, carts, cartItems, orders, shipments, shipmentItems, shipmentEvents, notifications, fundLedger, reimbursements, postageRates, supporters, sponsors, webhookEvents, reviews, reviewAggregates, reports, limits, auditLog, emailEvents, idempotencyKeys, isbnCache. Indexes are declared per access path in `convex/schema.ts`.

## Page map

Public `/ /books /books/[id] /u/[id] /support /sponsors /about /how-it-works /faq`. Signed in `/cart /checkout /checkout/confirmation/[orderNumber] /orders /orders/[orderNumber] /account{,/addresses,/notifications,/billing} /reviews`. Giver `/give /give/new /give/[id]/edit /give/orders /give/orders/[shipmentId]{,/packing-slip}`. Admin `/admin{,/listings,/orders,/reports,/reviews,/users,/fund,/sponsors,/audit}`. Legal `/privacy /terms /safety /report /cookies /support-terms`. Agent: `.md` twins, `/llms.txt`, `sitemap.xml`.

## State machines

Shipment (ship): placed > accepted > (awaiting_funding) > packing > shipped > delivered > completed. A giver who pays postage skips awaiting_funding and reserves nothing.
Shipment (pickup): placed > accepted > pickup_scheduled > picked_up > completed.
Cancel: from any state before shipped or picked_up. Problem: from shipped, delivered or picked_up; admin resolves to delivered or cancelled. Manual handoff: admin may move a ship shipment from accepted, awaiting_funding or packing to delivered, releasing any reservation.

Order status is derived: any problem > problem; all cancelled > cancelled; all non-cancelled completed > completed; all non-cancelled delivered, picked_up or completed > delivered; otherwise in_progress.

Listing: pending > available | rejected; available <> withdrawn.
Review: pending_blind > published (both exist or window closed); held (PII) > pending_blind or hidden; published > hidden.

Fund: available = credits + releases - reserves - debits. `debit_postage` is written together with a `release_postage` of the reservation, so available never goes below zero.

## Threat model

| Threat | Mitigation |
| --- | --- |
| Strangers meeting in person | Public meeting places only, hashed 6-digit code, 1 hour lock after 3 wrong tries, safety page |
| Minors | Terms require parent or guardian under 18; age never collected |
| Address exposure | AES-GCM encrypted at rest with a server key; giver sees it only after accept, only for ship shipments; snapshot deleted 30 days after completion; public pages show city and state |
| Fake accounts | Clerk auth, per-user limits, rate limits, first listings moderated |
| Spam listings | Moderation until 3 approvals, reports, rate limits |
| Draining the catalog | 5 per cart, 15 per 30 days, 30 minute holds capped at 2 hours |
| Cross-user access | Identity derived server side in every function; ownership checks; authorization matrix test |
| Upload abuse | Type and size allowlist checked server side, 6 photo cap |
| Review abuse | One per person per shipment, blind publish, PII hold, reports, admin hide |
| Webhook forgery | Svix signature verify, timestamp tolerance, unique event and payment id |
| Admin takeover | Role only in Clerk public metadata, read from the verified token, every admin action audited |
| Log leakage | No addresses, emails, tokens or payment data in logs |

## Test plan

`bun test` for pure rules and property tests (state machine, ledger). `convex-test` (vitest) for functions and the authorization matrix. Playwright plus manual browser runs for the nine scenarios. design-lint every milestone. Screenshots at 375, 768, 1440.
