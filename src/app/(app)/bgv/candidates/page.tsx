import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { Empty, PageHeader } from "@/components/ui";
import { PACKAGES } from "@/lib/bgv";
import { settle, statusLabel, verdictChip } from "@/lib/bgv-db";
import { date } from "@/lib/format";
import { formatMobile } from "@/lib/mobile";

export const metadata = { title: "Candidates" };

const FILTERS: Record<string, { label: string; where: Prisma.CandidateWhereInput }> = {
  all: { label: "All", where: {} },
  awaiting: { label: "Awaiting candidate", where: { status: "INVITED" } },
  running: { label: "Checks running", where: { status: "CHECKING" } },
  review: { label: "Needs review", where: { status: "COMPLETED", verdict: "REVIEW" } },
  red: { label: "Red flags", where: { status: "COMPLETED", verdict: "RED_FLAG" } },
  clear: { label: "Clear", where: { status: "COMPLETED", verdict: "CLEAR" } },
};

export default async function Candidates({ searchParams }: { searchParams: Promise<{ show?: string; q?: string; page?: string }> }) {
  const s = await requireSession({ app: "bgv" });
  await settle(s.org.id);
  const sp = await searchParams;
  const show = sp.show && FILTERS[sp.show] ? sp.show : "all";
  const q = (sp.q ?? "").trim().slice(0, 60);
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.CandidateWhereInput = {
    organizationId: s.org.id, ...FILTERS[show].where,
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { role: { contains: q, mode: "insensitive" } }, { phone: { contains: q.replace(/\D/g, "") || q } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    db.candidate.findMany({ where, orderBy: [{ createdAt: "desc" }, { name: "asc" }], take: 50, skip: (page - 1) * 50 }),
    db.candidate.count({ where }),
  ]);
  const href = (p: Record<string, string | number>) => `/bgv/candidates?${new URLSearchParams({ show, ...(q ? { q } : {}), ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, String(v)])) })}`;
  return (
    <>
      <PageHeader title="Candidates" subtitle={`${total} ${total === 1 ? "candidate" : "candidates"}`} actions={<Link href="/bgv/candidates/new" className="btn-primary">New candidate</Link>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {Object.entries(FILTERS).map(([k, f]) => (
          <Link key={k} href={`/bgv/candidates?show=${k}${q ? `&q=${encodeURIComponent(q)}` : ""}`} aria-current={k === show ? "true" : undefined}
            className={`rounded-full border px-3.5 py-1.5 text-[15px] ${k === show ? "border-pay bg-pay/15 text-ink" : "border-line text-muted hover:text-ink"}`}>{f.label}</Link>
        ))}
        <form className="ml-auto" action="/bgv/candidates">
          <input type="hidden" name="show" value={show} />
          <label htmlFor="q" className="sr-only">Search</label>
          <input id="q" name="q" defaultValue={q} placeholder="Search name, role or mobile" className="input min-h-10 w-64 py-2" />
        </form>
      </div>
      {rows.length === 0 ? (
        <Empty title="No candidates here">Add one, or upload a spreadsheet in <Link className="link" href="/bgv/bulk">Bulk checks</Link>.</Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead><tr className="border-b border-line"><th className="th">Candidate</th><th className="th">Role</th><th className="th">Package</th><th className="th">Joining</th><th className="th num">Score</th><th className="th">Status</th></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-b border-line last:border-0 hover:bg-soft">
                  <td className="td"><Link className="text-ink hover:text-focus" href={`/bgv/candidates/${c.id}`}>{c.name}</Link><span className="block text-sm text-muted-2">{formatMobile(c.phone)}</span></td>
                  <td className="td">{c.role}</td>
                  <td className="td">{PACKAGES[c.package].name}</td>
                  <td className="td">{c.joiningDate ? date(c.joiningDate) : "—"}</td>
                  <td className="td num">{c.riskScore ?? "—"}</td>
                  <td className="td">
                    <span className={c.status === "COMPLETED" ? verdictChip(c.verdict) : c.status === "CHECKING" ? "chip-wait" : "chip-muted"}>{statusLabel(c)}</span>
                    {c.decision && <span className="ml-2 text-sm text-muted">{c.decision === "CLEARED" ? "Cleared" : c.decision === "ON_HOLD" ? "On hold" : "Not cleared"}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {total > 50 && (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-[15px] text-muted">
          {page > 1 ? <Link className="link" href={href({ page: page - 1 })}>‹ Previous</Link> : <span />}
          <span>Page {page} of {Math.ceil(total / 50)}</span>
          {page * 50 < total ? <Link className="link" href={href({ page: page + 1 })}>Next ›</Link> : <span />}
        </nav>
      )}
    </>
  );
}
