import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { candidatesCsv } from "@/lib/export";

export async function GET() {
  const s = await getSession();
  if (!s) return new NextResponse("Not found", { status: 404 });
  const rows = await db.candidate.findMany({ where: { organizationId: s.org.id }, orderBy: { createdAt: "desc" }, include: { checks: true } });
  return new NextResponse(candidatesCsv(rows), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="bgv_candidates.csv"' } });
}
