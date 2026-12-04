#!/bin/sh
# Production start for hosts that run Node directly (e.g. Render): migrate, optional demo data, start.
set -e
npx prisma migrate deploy
if [ "$SEED_DEMO" = "1" ]; then
  SEED_IF_MISSING=1 npx tsx prisma/seed.ts || echo "Demo seed failed (continuing)"
fi
exec npx next start -H 0.0.0.0 -p "${PORT:-3000}"
