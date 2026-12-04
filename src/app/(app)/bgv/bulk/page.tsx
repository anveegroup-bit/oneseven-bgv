import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { PACKAGES, type PackageKey } from "@/lib/bgv";
import { demoMode } from "@/lib/mobile";
import { dateTime, num } from "@/lib/format";
import { uploadBatch } from "../actions";

export const metadata = { title: "Bulk checks" };

export default async function Bulk() {
  const s = await requireSession({ app: "bgv" });
  const [batches, settings] = await Promise.all([
    db.batch.findMany({ where: { organizationId: s.org.id }, orderBy: { createdAt: "desc" }, take: 20, include: { _count: { select: { candidates: true } } } }),
    db.bgvSettings.findUnique({ where: { organizationId: s.org.id } }),
  ]);
  return (
    <>
      <PageHeader title="Bulk checks" subtitle="Upload your joiners' spreadsheet. We fix mobile numbers, merge duplicates and send every consent link." />
      <ActionForm action={uploadBatch} className="card grid max-w-[980px] gap-6 p-6 lg:grid-cols-2">
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="file">Spreadsheet (.xlsx or .csv)</label>
            <input id="file" name="file" type="file" required accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              className="input py-2 file:mr-3 file:rounded-md file:border-0 file:bg-pay/20 file:px-3 file:py-1.5 file:text-ink" />
            <p className="mt-2 text-sm text-muted-2">Columns: Name, Mobile, and optionally Email, Role, Joining date. <a className="link" href="/bgv/bulk/template" download>Download a template</a></p>
          </div>
          {demoMode() && (
            <label className="flex items-start gap-3 text-[15px] text-ink-2">
              <input type="checkbox" name="simulate" defaultChecked className="mt-1 h-5 w-5 accent-[#1f9bb4]" />
              <span>Demo: act as if every candidate opened the link and gave consent, so checks start straight away.</span>
            </label>
          )}
        </div>
        <fieldset className="space-y-2">
          <legend className="label">Package for everyone in the file</legend>
          {(Object.keys(PACKAGES) as PackageKey[]).map((k) => (
            <label key={k} className="choice py-3">
              <input type="radio" name="package" value={k} defaultChecked={k === (settings?.defaultPackage ?? "STANDARD")} className="h-4 w-4 accent-[#1f9bb4]" />
              <span className="flex-1 text-ink">{PACKAGES[k].name}</span><span className="text-sm text-muted">{PACKAGES[k].checks.length} checks</span>
            </label>
          ))}
          <button className="btn-primary mt-2 w-full">Upload and send links</button>
        </fieldset>
      </ActionForm>

      <section className="mt-8" aria-labelledby="past">
        <h2 id="past" className="mb-3 text-xl">Uploads</h2>
        {batches.length === 0 ? <p className="text-muted">No uploads yet.</p> : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead><tr className="border-b border-line"><th className="th">File</th><th className="th">Uploaded</th><th className="th">Package</th><th className="th num">Candidates</th><th className="th num">Fixed</th></tr></thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.id} className="border-b border-line last:border-0 hover:bg-soft">
                    <td className="td"><Link className="text-ink hover:text-focus" href={`/bgv/bulk/${b.id}`}>{b.fileName}</Link></td>
                    <td className="td">{dateTime(b.createdAt)}</td>
                    <td className="td">{PACKAGES[b.package].name}</td>
                    <td className="td num">{num(b._count.candidates)}</td>
                    <td className="td num">{b.fixed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
