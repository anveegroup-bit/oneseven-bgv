import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { CHECKS, duration } from "@/lib/bgv";
import { settle, statusLabel, verdictChip } from "@/lib/bgv-db";
import { num } from "@/lib/format";
import { AutoRefresh } from "@/components/auto-refresh";
import { Notice } from "@/components/bits";

export const metadata = { title: "Dashboard" };

const monthStart = (d: Date, add = 0) => new Date(d.getFullYear(), d.getMonth() + add, 1);
const MONTH = (d: Date) => d.toLocaleDateString("en-IN", { month: "long" });

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const s = await requireSession({ app: "bgv" });
  const { notice } = await searchParams;
  await settle(s.org.id);
  const now = new Date();
  const start = monthStart(now), next = monthStart(now, 1), prev = monthStart(now, -1);
  const org = { candidate: { organizationId: s.org.id } };
  const [checks, prevCount, completed, awaiting, recent] = await Promise.all([
    db.check.findMany({ where: { ...org, startedAt: { gte: start, lt: next } }, select: { type: true, status: true, startedAt: true, completedAt: true } }),
    db.check.count({ where: { ...org, startedAt: { gte: prev, lt: start } } }),
    db.candidate.findMany({ where: { organizationId: s.org.id, status: "COMPLETED", completedAt: { gte: start, lt: next } }, select: { verdict: true, consentAt: true, completedAt: true } }),
    db.candidate.count({ where: { organizationId: s.org.id, status: "INVITED" } }),
    db.candidate.findMany({ where: { organizationId: s.org.id }, orderBy: { createdAt: "desc" }, take: 6 }),
  ]);

  const change = prevCount ? Math.round(((checks.length - prevCount) / prevCount) * 100) : null;
  const instant = checks.filter((c) => CHECKS[c.type].instant && c.status === "DONE" && c.startedAt && c.completedAt && c.completedAt <= now);
  const fast = instant.filter((c) => c.completedAt!.getTime() - c.startedAt!.getTime() <= 60_000).length;
  const turn = completed.filter((c) => c.consentAt && c.completedAt);
  const avgMs = turn.length ? turn.reduce((a, c) => a + (c.completedAt!.getTime() - c.consentAt!.getTime()), 0) / turn.length : 0;
  const counts = { CLEAR: 0, REVIEW: 0, RED_FLAG: 0 };
  for (const c of completed) if (c.verdict) counts[c.verdict]++;

  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const perDay = Array.from({ length: days }, (_, i) => checks.filter((c) => c.startedAt!.getDate() === i + 1).length);
  const max = Math.max(1, ...perDay);

  return (
    <>
      <AutoRefresh seconds={20} />
      <PageHeader
        eyebrow="Employee BGV"
        title={`Background checks · ${MONTH(now)}`}
        subtitle={`${s.org.name}`}
        actions={<><Link href="/bgv/bulk" className="btn-secondary">Bulk checks</Link><Link href="/bgv/candidates/new" className="btn-primary">New candidate</Link></>}
      />
      {notice && <div className="mb-5"><Notice kind={notice === "denied" ? "warn" : "ok"}>{notice === "reset" ? "Your password has been changed." : notice === "welcome" ? `Welcome to ${s.org.name}!` : "Your role doesn't have access to that page."}</Notice></div>}
      <section aria-label="This month" className="grid gap-4 sm:grid-cols-3">
        <div className="card p-[22px]">
          <p className="text-[15px] text-muted">Checks this month</p>
          <p className="mt-2 text-[40px] leading-none font-light">{num(checks.length)}</p>
          <p className="mt-2 text-sm text-muted-2">{change === null ? `None in ${MONTH(prev)}` : <><span className={change >= 0 ? "text-ok" : "text-bad"}>{change >= 0 ? "▲" : "▼"} {Math.abs(change)}%</span> vs {MONTH(prev)}</>}</p>
        </div>
        <div className="card p-[22px]">
          <p className="text-[15px] text-muted">Instant checks</p>
          <p className="mt-2 text-[40px] leading-none font-light">{instant.length ? `${Math.round((fast / instant.length) * 100)}%` : "—"}</p>
          <p className="mt-2 text-sm text-muted-2">done in under 1 minute</p>
        </div>
        <div className="card p-[22px]">
          <p className="text-[15px] text-muted">Average turnaround</p>
          <p className="mt-2 text-[40px] leading-none font-light">{turn.length ? duration(avgMs) : "—"}</p>
          <p className="mt-2 text-sm text-muted-2">consent to full report</p>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section className="card p-6" aria-labelledby="perday">
          <h2 id="perday" className="text-xl">Checks per day</h2>
          <svg role="img" aria-label={`Checks started per day in ${MONTH(now)}`} viewBox={`0 0 ${days * 20} 150`} className="mt-5 h-[170px] w-full" preserveAspectRatio="none">
            <line x1="0" x2={days * 20} y1="140" y2="140" stroke="#22314a" strokeWidth="1" />
            {perDay.map((v, i) => {
              const h = v ? Math.max(3, (v / max) * 130) : 0;
              return (
                <g key={i}>
                  <rect x={i * 20 + 3} y={140 - h} width="14" height={h} rx="3" fill={i + 1 === now.getDate() ? "#3cc3d9" : "#1f9bb4"}><title>{`${i + 1} ${MONTH(now)}: ${v} checks`}</title></rect>
                  <rect x={i * 20} y="0" width="20" height="150" fill="transparent"><title>{`${i + 1} ${MONTH(now)}: ${v} checks`}</title></rect>
                </g>
              );
            })}
          </svg>
          <div className="mt-1 flex justify-between text-xs text-muted-2"><span>1</span><span>{Math.ceil(days / 2)}</span><span>{days}</span></div>
          <details className="mt-3 text-sm text-muted"><summary className="cursor-pointer">Show as table</summary>
            <table className="mt-2 w-full"><tbody>{perDay.map((v, i) => v ? <tr key={i}><td className="py-0.5">{i + 1} {MONTH(now)}</td><td className="num">{v}</td></tr> : null)}</tbody></table>
          </details>
        </section>
        <section className="card p-6" aria-labelledby="results">
          <h2 id="results" className="text-xl">Results</h2>
          <ul className="mt-4 divide-y divide-line">
            {[
              { label: "Clear", v: counts.CLEAR, cls: "bg-ok", href: "/bgv/candidates?show=clear" },
              { label: "Needs review", v: counts.REVIEW, cls: "bg-amber-300", href: "/bgv/candidates?show=review" },
              { label: "Red flags", v: counts.RED_FLAG, cls: "bg-bad", href: "/bgv/candidates?show=red" },
              { label: "Awaiting candidate", v: awaiting, cls: "bg-muted-2", href: "/bgv/candidates?show=awaiting" },
            ].map((r) => (
              <li key={r.label}>
                <Link href={r.href} className="flex items-center gap-3 py-3 hover:text-ink">
                  <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${r.cls}`} />
                  <span className="flex-1 text-ink-2">{r.label}</span>
                  <span className="text-2xl font-light tabular-nums">{num(r.v)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-2">Reports completed in {MONTH(now)}; awaiting = all open consent links.</p>
        </section>
      </div>

      <section className="card mt-6 overflow-x-auto" aria-labelledby="recent">
        <div className="flex items-center justify-between px-5 pt-5"><h2 id="recent" className="text-xl">Latest candidates</h2><Link href="/bgv/candidates" className="link text-[15px]">See all</Link></div>
        <table className="mt-3 w-full min-w-[560px]">
          <thead><tr className="border-b border-line"><th className="th">Candidate</th><th className="th">Role</th><th className="th num">Score</th><th className="th">Status</th></tr></thead>
          <tbody>
            {recent.map((c) => (
              <tr key={c.id} className="border-b border-line last:border-0 hover:bg-soft">
                <td className="td"><Link className="text-ink hover:text-focus" href={`/bgv/candidates/${c.id}`}>{c.name}</Link></td>
                <td className="td">{c.role}</td>
                <td className="td num">{c.riskScore ?? "—"}</td>
                <td className="td"><span className={c.status === "COMPLETED" ? verdictChip(c.verdict) : "chip-muted"}>{statusLabel(c)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
