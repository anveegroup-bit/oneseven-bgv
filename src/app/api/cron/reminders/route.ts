import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sendSms } from "@/lib/mailer";
import { safeEqualHex, sha256 } from "@/lib/tokens";

/**
 * Daily reminders for candidates who haven't opened their link: one a day, up to 3, while the link is valid.
 * Call with `Authorization: Bearer $CRON_SECRET` (Vercel Cron sends this automatically).
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!secret || !safeEqualHex(sha256(given), sha256(secret))) return new NextResponse("Unauthorized", { status: 401 });
  const now = new Date();
  const dayAgo = new Date(now.getTime() - 22 * 3600_000);
  const due = await db.candidate.findMany({
    where: { status: "INVITED", linkExpiresAt: { gt: now }, reminders: { lt: 3 }, createdAt: { lt: dayAgo }, OR: [{ remindedAt: null }, { remindedAt: { lt: dayAgo } }] },
    include: { organization: true },
    take: 500,
  });
  const base = (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, "");
  for (const c of due) {
    await sendSms(c.phone, `Reminder from ${c.organization.name}: ${c.name.split(" ")[0]}, please complete your background verification (about 3 minutes): ${base}/c/${c.code}`);
    await db.candidate.update({ where: { id: c.id }, data: { remindedAt: now, reminders: { increment: 1 } } });
  }
  return NextResponse.json({ reminded: due.length });
}
