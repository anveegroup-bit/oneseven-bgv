import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Used by the container health check and the hosting platform. */
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
