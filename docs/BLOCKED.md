# Manual steps only the owner can do

Nothing fakes success. Until step 2 is done, every page on https://bookshare.egeuysal.com returns
"Internal Server Error", because the server has no Clerk secret key.

## Finish the launch, in order

1. **DNS.** Done on 2026-11-27: the six Clerk records are in Cloudflare and Clerk verified DNS and email.
   SSL was still being issued. Check with `npx -y clerk@latest deploy status --wait`.
2. **Secrets.** Run `bash scripts/setup-production-secrets.sh`. Values are typed at hidden prompts.
3. **Google sign-in.** Production needs your own Google OAuth client (redirect
   `https://clerk.bookshare.egeuysal.com/v1/oauth_callback`), or turn Google off in the Clerk
   production instance and use email only.
4. **Billing.** In the production instance Billing is inactive and Stripe is not connected. The five paid
   plans already exist. Connect Stripe, then turn Billing on for users and organizations. Then check
   /support: it must not offer checkout while Billing is off.
5. **Admins.** After you and your dad sign up on the live site, set public metadata `{"role":"admin"}` on both.
6. **Email.** Use a new Resend key and delete the one pasted into chat on 2026-11-26. `EMAIL_FROM` needs a
   verified domain. No real email has been sent.
7. **Lawyer review** of every legal page and docs/LEGAL_FLAGS.md.

## Already set up

- Cloudflare Worker `bookshare` with R2 bucket `bookshare-photos` and per-IP limits.
- Convex production `expert-porcupine-760` (project ege-uysal/bookshare): functions, indexes, postage rates,
  `CLERK_JWT_ISSUER_DOMAIN`, `SITE_URL`. `ALLOW_SEED` is not set and must stay unset.
- Clerk production instance for bookshare.egeuysal.com: `convex` JWT template, webhook endpoint
  `https://expert-porcupine-760.convex.site/webhooks/clerk`.

## Local webhooks

No tunnel needed. Run `npx -y clerk@latest webhooks listen --forward-to http://127.0.0.1:3211/webhooks/clerk`,
and set that endpoint's secret with `bunx convex env set CLERK_WEBHOOK_SIGNING_SECRET`. The browser
scenarios replace it with a throwaway one, so set it again afterward.

## Not tested with real payment events

Failed charge, cancellation, renewal and sponsor (organization) checkout. Failed and canceled states are
covered only by locally signed webhooks.
