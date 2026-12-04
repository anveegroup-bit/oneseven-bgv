#!/bin/sh
# Build for Vercel. Vercel runs only the build (no start script), so the database work happens here:
# generate the Prisma client, apply migrations, optionally load the demo data once, then build.
set -e
if [ -z "$DATABASE_URL" ] && [ -n "$POSTGRES_PRISMA_URL" ]; then
  export DATABASE_URL="$POSTGRES_PRISMA_URL"   # Vercel Postgres naming
fi
if [ -z "$DATABASE_URL" ]; then
  echo "ERROR: DATABASE_URL is not set. Add a Postgres database (e.g. Vercel Storage → Neon) and redeploy." >&2
  exit 1
fi
# Migrations and seeding need a direct (unpooled) connection; Neon on Vercel provides one.
DIRECT_URL="${DATABASE_URL_UNPOOLED:-${POSTGRES_URL_NON_POOLING:-$DATABASE_URL}}"
npx prisma generate
DATABASE_URL="$DIRECT_URL" npx prisma migrate deploy
if [ "$SEED_DEMO" = "1" ]; then
  DATABASE_URL="$DIRECT_URL" SEED_IF_MISSING=1 npx tsx prisma/seed.ts
fi
npx next build
