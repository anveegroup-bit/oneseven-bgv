import Link from "next/link";
import { requireSession, canManage } from "@/lib/auth";
import { db } from "@/lib/db";
import { Empty, PageHeader } from "@/components/ui";
import { CHECKS } from "@/lib/bgv";
import { settle, verdictChip } from "@/lib/bgv-db";
import { date } from "@/lib/format";
import { verifyCheck } from "../actions";
import { VerifyForm } from "../candidates/[id]/verify-form";

export const metadata = { title: "Checks" };

/** HR's queue: checks to verify by hand, and finished reports with something to review. */
export default async function Checks() {
  const s = await requireSession({ app: "bgv" });
  await settle(s.org.id);
  const [manual, review] = await Promise.all([
    db.check.findMany({ where: { status: "MANUAL", candidate: { organizationId: s.org.id, status: "CHECKING" } }, include: { candidate: true }, orderBy: { createdAt: "asc" }, take: 100 }),
    db.candidate.findMany({ where: { organizationId: s.org.id, status: "COMPLETED", verdict: { in: ["REVIEW", "RED_FLAG"] }, decision: null }, include: { checks: { where: { result: { in: ["REVIEW", "RED_FLAG"] } } } }, orderBy: [{ riskScore: "desc" }], take: 100 }),
  ]);
  const decider = canManage(s.role);
  return (
    <>
      <PageHeader title="Checks" subtitle="What needs a person: checks to verify by hand, and reports to review before joining." />
      <section aria-labelledby="rev" className="mb-8">
        <h2 id="rev" className="mb-3 text-xl">To review · {review.length}</h2>
        {review.length === 0 ? <Empty title="Nothing to review">Reports with a flag appear here until HR decides.</Empty> : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[680px]">
              <thead><tr className="border-b border-line"><th className="th">Candidate</th><th className="th">What to review</th><th className="th num">Score</th><th className="th">Joining</th></tr></thead>
              <tbody>
                {review.map((c) => (
                  <tr key={c.id} className="border-b border-line last:border-0 hover:bg-soft">
                    <td className="td"><Link className="text-ink hover:text-focus" href={`/bgv/candidates/${c.id}`}>{c.name}</Link><span className="block text-sm text-muted-2">{c.role}</span></td>
                    <td className="td">{c.checks.map((k) => <span key={k.id} className={`${verdictChip(k.result)} mr-2 mb-1`}>{CHECKS[k.type].label}: {k.summary}</span>)}</td>
                    <td className="td num">{c.riskScore}</td>
                    <td className="td">{c.joiningDate ? date(c.joiningDate) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section aria-labelledby="man">
        <h2 id="man" className="mb-3 text-xl">To verify by hand · {manual.length}</h2>
        {manual.length === 0 ? <Empty title="No manual checks">Checks without a connected verification partner wait here.</Empty> : (
          <ul className="space-y-3">
            {manual.map((k) => (
              <li key={k.id} className="card p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-ink"><Link className="hover:text-focus" href={`/bgv/candidates/${k.candidateId}`}>{k.candidate.name}</Link> · {CHECKS[k.type].label}</p>
                  <span className="text-sm text-muted">Source: {k.source}</span>
                </div>
                {decider ? <VerifyForm action={verifyCheck.bind(null, k.id)} label={CHECKS[k.type].label} /> : <p className="mt-1 text-sm text-muted">An HR manager verifies this.</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
