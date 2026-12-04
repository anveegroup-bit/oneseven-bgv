import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { CHECKS, PACKAGES, duration, type PackageKey } from "@/lib/bgv";
import { settle } from "@/lib/bgv-db";
import { num } from "@/lib/format";

export const metadata = { title: "Reports" };

const MONTHS = 6;

export default async function Reports() {
  const s = await requireSession({ app: "bgv" });
  await settle(s.org.id);
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() - (MONTHS - 1), 1);
  const [cands, checks] = await Promise.all([
    db.candidate.findMany({ where: { organizationId: s.org.id, createdAt: { gte: from } }, select: { createdAt: true, status: true, verdict: true, package: true, consentAt: true, completedAt: true } }),
    db.check.findMany({ where: { candidate: { organizationId: s.org.id }, completedAt: { gte: from }, status: "DONE" }, select: { type: true, result: true } }),
  ]);
  const months = Array.from({ length: MONTHS }, (_, i) => new Date(from.getFullYear(), from.getMonth() + i, 1));
  const rows = months.map((m) => {
    const inM = cands.filter((c) => c.createdAt.getFullYear() === m.getFullYear() && c.createdAt.getMonth() === m.getMonth());
    const done = inM.filter((c) => c.status === "COMPLETED");
    const t = done.filter((c) => c.consentAt && c.completedAt);
    return {
      label: m.toLocaleDateString("en-IN", { month: "short", year: "numeric" }),
      invited: inM.length, consented: inM.filter((c) => c.consentAt).length, done: done.length,
      clear: done.filter((c) => c.verdict === "CLEAR").length, review: done.filter((c) => c.verdict === "REVIEW").length, red: done.filter((c) => c.verdict === "RED_FLAG").length,
      tat: t.length ? duration(t.reduce((a, c) => a + c.completedAt!.getTime() - c.consentAt!.getTime(), 0) / t.length) : "—",
    };
  });
  const types = Object.keys(CHECKS) as (keyof typeof CHECKS)[];
  return (
    <>
      <PageHeader title="Reports" subtitle={`Last ${MONTHS} months`} actions={<a className="btn-secondary" href="/bgv/reports/export">Download all candidates (CSV)</a>} />
      <section className="card overflow-x-auto" aria-labelledby="bm">
        <h2 id="bm" className="px-5 pt-5 text-xl">By month</h2>
        <table className="mt-3 w-full min-w-[760px]">
          <thead><tr className="border-b border-line"><th className="th">Month</th><th className="th num">Invited</th><th className="th num">Consented</th><th className="th num">Completed</th><th className="th num">Clear</th><th className="th num">Review</th><th className="th num">Red flag</th><th className="th num">Avg turnaround</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.label} className="border-b border-line last:border-0">
              <td className="td text-ink">{r.label}</td><td className="td num">{num(r.invited)}</td><td className="td num">{num(r.consented)}</td><td className="td num">{num(r.done)}</td>
              <td className="td num">{num(r.clear)}</td><td className="td num">{num(r.review)}</td><td className="td num">{num(r.red)}</td><td className="td num">{r.tat}</td>
            </tr>
          ))}</tbody>
        </table>
        <p className="px-5 pb-4 text-xs text-muted-2">Grouped by the month the candidate was added. Consent rate shows how many opened the link and signed.</p>
      </section>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card overflow-x-auto" aria-labelledby="bc">
          <h2 id="bc" className="px-5 pt-5 text-xl">By check</h2>
          <table className="mt-3 w-full">
            <thead><tr className="border-b border-line"><th className="th">Check</th><th className="th num">Done</th><th className="th num">Flagged</th></tr></thead>
            <tbody>{types.map((t) => { const k = checks.filter((c) => c.type === t); return k.length ? (
              <tr key={t} className="border-b border-line last:border-0"><td className="td">{CHECKS[t].label}</td><td className="td num">{num(k.length)}</td><td className="td num">{num(k.filter((c) => c.result !== "CLEAR").length)}</td></tr>
            ) : null; })}</tbody>
          </table>
        </section>
        <section className="card overflow-x-auto" aria-labelledby="bp">
          <h2 id="bp" className="px-5 pt-5 text-xl">By package</h2>
          <table className="mt-3 w-full">
            <thead><tr className="border-b border-line"><th className="th">Package</th><th className="th num">Candidates</th></tr></thead>
            <tbody>{(Object.keys(PACKAGES) as PackageKey[]).map((p) => (
              <tr key={p} className="border-b border-line last:border-0"><td className="td">{PACKAGES[p].name}</td><td className="td num">{num(cands.filter((c) => c.package === p).length)}</td></tr>
            ))}</tbody>
          </table>
        </section>
      </div>
    </>
  );
}
