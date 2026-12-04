import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";

/** The candidate's selfie, for signed-in staff of the same company only. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s) return new NextResponse("Not found", { status: 404 });
  const { id } = await params;
  const c = await db.candidate.findFirst({ where: { id, organizationId: s.org.id }, select: { selfie: true, selfieType: true } });
  if (!c?.selfie || !c.selfieType) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(c.selfie), {
    headers: { "content-type": c.selfieType, "cache-control": "private, no-store", "content-security-policy": "sandbox", "x-content-type-options": "nosniff" },
  });
}
