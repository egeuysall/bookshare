# Test helpers (development only)

There is no demo catalog. Every book shown on the site was listed by a signed-in person.

`convex/seed.ts` holds helpers for the browser tests. They throw unless the deployment has
`ALLOW_SEED=true`, which must never be set in production. Tests create short-lived "Test fixture"
listings and remove them with `seed:removeTestListings`, which only touches test accounts.

Postage rates are real data: `bunx convex run rates:install`.
