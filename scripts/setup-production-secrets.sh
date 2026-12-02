#!/usr/bin/env bash
# Sets the production secrets. Run it yourself: every value is typed at a hidden prompt
# and goes straight to Cloudflare or Convex. Nothing is printed or written to disk.
set -euo pipefail
cd "$(dirname "$0")/.."
deployment="expert-porcupine-760"

clerk="https://dashboard.clerk.com/apps/app_3MfGmmncXxau4bNGAVQZ9aJzaae/instances/ins_3MfsLzekkQsZOk2Db4v9PpeOOVu"
# Opens the page that holds the next value, so you only copy and paste.
show() { echo "Opening $1"; open "$1" 2>/dev/null || true; }

names() { bunx convex env list --names-only --deployment "$deployment"; }

show "$clerk/api-keys"
echo "1/4 Clerk secret key (sk_live_...), from the Clerk dashboard, Production, API keys. Goes to Cloudflare."
bunx wrangler secret put CLERK_SECRET_KEY --name bookshare

echo "2/4 Address encryption key (generated for you)."
if names | grep -qx ADDRESS_KEY; then
  echo "Already set. Left alone: changing it would make saved addresses unreadable."
else
  openssl rand -base64 48 | tr -d '\n' | bunx convex env set ADDRESS_KEY --deployment "$deployment"
fi

show "$clerk/webhooks"
echo "3/4 Webhook signing secret (whsec_...): Clerk dashboard, Production, Webhooks, the endpoint ending /webhooks/clerk."
bunx convex env set CLERK_WEBHOOK_SIGNING_SECRET --deployment "$deployment"

echo "4/4 Email. Use a NEW Resend key, and delete the one that was pasted into chat."
read -r -p "Set up email now? [y/N] " email
if [[ "$email" == [yY] ]]; then
  show "https://resend.com/api-keys"
  bunx convex env set RESEND_API_KEY --deployment "$deployment"
  read -r -p "Sender, for example bookshare <hello@yourverifieddomain.com>: " from
  bunx convex env set EMAIL_FROM "$from" --deployment "$deployment"
fi

echo "Settings now on Convex production:"
names
