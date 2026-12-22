#!/usr/bin/env bash
# Build for a Render Web Service whose Root Directory is the repository root.
#   Build Command:  bash backend/scripts/render-build.sh
#   Start Command:  npm start --prefix backend
# Order matters: the backend and the dashboard use the shared packages.
# Dev dependencies are installed on purpose: the server runs with tsx and the build needs
# typescript, prisma and vite.
set -euo pipefail

# Work from the repository root, wherever the script is started from.
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

step() { printf '\n==> %s\n' "$1"; }

step "packages/shared"
(cd packages/shared && npm ci --include=dev && npm run build)

step "packages/rule-engine"
(cd packages/rule-engine && npm ci --include=dev && npm run build)

step "backend (dependencies and Prisma Client)"
(
  cd backend
  npm ci --include=dev
  # Generating the client reads no database, but the schema names DIRECT_URL, which the running
  # server does not use. A placeholder keeps the build from failing when only DATABASE_URL is set.
  DIRECT_URL="${DIRECT_URL:-postgresql://build:build@localhost:5432/build}" npx prisma generate
)

step "admin-ui (dashboard build)"
(cd admin-ui && npm ci --include=dev && npm run build)

# Fail the build, not the first request, when the dashboard is missing.
test -f admin-ui/dist/index.html || { echo "admin-ui/dist/index.html is missing" >&2; exit 1; }

step "done"
