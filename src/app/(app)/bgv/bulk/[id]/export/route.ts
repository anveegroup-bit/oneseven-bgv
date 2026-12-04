import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { candidatesCsv } from "@/lib/export";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s) return new NextResponse("Not found", { status: 404 });
  const { id } = await params;
  const b = await db.batch.findFirst({ where: { id, organizationId: s.org.id } });
  if (!b) return new NextResponse("Not found", { status: 404 });
  const rows = await db.candidate.findMany({ where: { batchId: b.id }, orderBy: { name: "asc" }, include: { checks: true } });
  const name = b.fileName.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "_");
  return new NextResponse(candidatesCsv(rows), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}_results.csv"` } });
}
