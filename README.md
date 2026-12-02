# bookshare

Give and receive free books in the United States. Next.js, Convex, Clerk.

## Run locally

Run each in its own terminal.

```bash
CONVEX_AGENT_MODE=anonymous bunx convex dev
```

```bash
bun run dev
```

Open http://localhost:3000. `.env.example` lists the variables. The catalog holds real listings only.

## Checks

`bun run check` runs typecheck, lint, unit and Convex tests, and the design lint. CI runs the same.
`bun run e2e` runs the browser tests. It needs both servers, `ALLOW_SEED`, and the Clerk test users
`e2e-{receiver,giver,giver2,admin}+clerk_test@example.com` (the last with public metadata `{"role":"admin"}`).
The tests remove what they create. `bun scripts/checkout-load.ts` checks checkout under contention.

## Deploy

Backend: `CONVEX_DEPLOYMENT=prod:expert-porcupine-760 bunx convex deploy`. Website: `bun run deploy`.
First-time production secrets: `bash scripts/setup-production-secrets.sh`.

## Docs

`docs/PROGRESS.md`, `docs/BLOCKED.md`, `docs/DECISIONS.md`, `docs/PLAN.md`, `docs/LEGAL_FLAGS.md`.
