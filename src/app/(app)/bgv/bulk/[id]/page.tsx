import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { AutoRefresh } from "@/components/auto-refresh";
import { CHECKS, PACKAGES, duration, type CheckType } from "@/lib/bgv";
import { settle, statusLabel, verdictChip } from "@/lib/bgv-db";
import { num } from "@/lib/format";

export const metadata = { title: "Bulk upload" };

export default async function BatchPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }> }) {
  const s = await requireSession({ app: "bgv" });
  await settle(s.org.id);
  const { id } = await params;
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const b = await db.batch.findFirst({ where: { id, organizationId: s.org.id } });
  if (!b) notFound();
  const instantTypes = (Object.keys(CHECKS) as CheckType[]).filter((t) => CHECKS[t].instant);
  const [byStatus, byVerdict, checksStarted, checksRunning, instantRunning, rows, total, settings] = await Promise.all([
    db.candidate.groupBy({ by: ["status"], where: { batchId: b.id }, _count: true }),
    db.candidate.groupBy({ by: ["verdict"], where: { batchId: b.id, status: "COMPLETED" }, _count: true }),
    db.check.count({ where: { candidate: { batchId: b.id }, startedAt: { not: null } } }),
    db.check.count({ where: { candidate: { batchId: b.id }, status: "RUNNING" } }),
    db.check.count({ where: { candidate: { batchId: b.id }, status: "RUNNING", type: { in: instantTypes } } }),
    db.candidate.findMany({ where: { batchId: b.id }, orderBy: [{ riskScore: { sort: "desc", nulls: "last" } }, { name: "asc" }], take: 50, skip: (page - 1) * 50 }),
    db.candidate.count({ where: { batchId: b.id } }),
    db.bgvSettings.findUnique({ where: { organizationId: s.org.id } }),
  ]);
  const st = (k: string) => byStatus.find((x) => x.status === k)?._count ?? 0;
  const vd = (k: string) => byVerdict.find((x) => x.verdict === k)?._count ?? 0;
  const skipped = (b.skipped ?? []) as { row: number; reason: string }[];
  return (
    <>
      {checksRunning > 0 && <AutoRefresh seconds={3} />}
      <PageHeader crumbs={[{ href: "/bgv/bulk", label: "Bulk checks" }]} title={b.fileName} subtitle={`${num(b.rows)} rows · ${PACKAGES[b.package].name}`}
        actions={<a href={`/bgv/bulk/${b.id}/export`} className="btn-secondary">Download results (CSV)</a>} />
      <section className="grid gap-4 sm:grid-cols-4" aria-label="Upload">
        {[
          ["Rows read", num(b.rows), b.fixed ? `${b.fixed} fixed` : "No fixes needed"],
          ["Consent links sent", `${num(b.linksSent)}/${num(total)}`, st("INVITED") ? `${num(st("INVITED"))} awaiting candidate` : "Everyone responded"],
          ["Checks started", num(checksStarted), instantRunning ? `${num(instantRunning)} instant results in progress` : checksStarted ? "Instant results in" : "Starts as candidates consent"],
          ["Time taken", duration(b.seconds * 1000), "upload to links sent"],
        ].map(([l, v, h]) => (
          <div key={l} className="card p-5"><p className="text-[15px] text-muted">{l}</p><p className="mt-2 text-[32px] leading-none font-light">{v}</p><p className="mt-2 text-sm text-muted-2">{h}</p></div>
        ))}
      </section>
      {skipped.length > 0 && (
        <details className="card mt-4 p-5"><summary className="cursor-pointer text-amber-200">{skipped.length} {skipped.length === 1 ? "row" : "rows"} skipped</summary>
          <ul className="mt-2 space-y-1 text-[15px] text-muted">{skipped.map((x) => <li key={x.row}>Row {x.row}: {x.reason}</li>)}</ul>
        </details>
      )}
      <section className="mt-6 grid gap-4 sm:grid-cols-3" aria-label="Results">
        {[["Clear", vd("CLEAR"), "text-ok"], ["Needs review", vd("REVIEW"), "text-amber-200"], ["Red flags", vd("RED_FLAG"), "text-bad"]].map(([l, v, cls]) => (
          <div key={l as string} className="card p-5"><p className={`text-[15px] ${cls}`}>{l}</p><p className="mt-2 text-[32px] leading-none font-light">{num(v)}</p></div>
        ))}
      </section>
      <div className="card mt-6 overflow-x-auto">
        <table className="w-full min-w-[620px]">
          <thead><tr className="border-b border-line"><th className="th">Candidate</th><th className="th">Role</th><th className="th num">Score</th><th className="th">Result</th></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className="border-b border-line last:border-0 hover:bg-soft">
                <td className="td"><Link className="text-ink hover:text-focus" href={`/bgv/candidates/${c.id}`}>{c.name}</Link></td>
                <td className="td">{c.role}</td>
                <td className="td num">{c.riskScore ?? "—"}</td>
                <td className="td"><span className={c.status === "COMPLETED" ? verdictChip(c.verdict) : "chip-muted"}>{c.status === "COMPLETED" && c.verdict === "REVIEW" ? "Review" : statusLabel(c)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {total > 50 && (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-[15px] text-muted">
          {page > 1 ? <Link className="link" href={`?page=${page - 1}`}>‹ Previous</Link> : <span />}
          <span>Page {page} of {Math.ceil(total / 50)}</span>
          {page * 50 < total ? <Link className="link" href={`?page=${page + 1}`}>Next ›</Link> : <span />}
        </nav>
      )}
      <p className="mt-5 text-[15px] text-muted">
        {settings?.webhookUrl ? "Results are sent to your HRMS and Payroll through your webhook as each report completes." : <>Send results to your HRMS and Payroll automatically: <Link className="link" href="/bgv/integrations">set up a webhook</Link>, or download the CSV.</>}
      </p>
    </>
  );
}
