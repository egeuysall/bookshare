#!/usr/bin/env bash
# Deploys the website to Cloudflare. Builds from a clean copy without any .env file,
# because OpenNext would bundle .env.local (development keys) into the Worker.
# Convex is deployed separately: CONVEX_DEPLOYMENT=prod:expert-porcupine-760 npx convex deploy
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "${work:?}"' EXIT
rsync -a --exclude='.env*' --exclude='.dev.vars' --exclude=node_modules --exclude=.convex --exclude=.next \
  --exclude=.open-next --exclude=.wrangler --exclude=.git --exclude='test-results*' "$root/" "$work/"
cd "$work"
bun install --frozen-lockfile

export NEXT_PUBLIC_CONVEX_URL="https://expert-porcupine-760.convex.cloud"
# A publishable key is public: it is the Clerk frontend host, base64 encoded.
export NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_live_$(printf 'clerk.bookshare.egeuysal.com$' | base64 | tr -d '=\n')"
unset CLERK_SECRET_KEY

bun run cf:build
bunx opennextjs-cloudflare deploy
