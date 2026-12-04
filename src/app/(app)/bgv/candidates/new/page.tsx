import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { PACKAGES, CHECKS, type PackageKey } from "@/lib/bgv";
import { createCandidate } from "../../actions";

export const metadata = { title: "New candidate" };

export default async function NewCandidate() {
  const s = await requireSession({ app: "bgv" });
  const settings = await db.bgvSettings.findUnique({ where: { organizationId: s.org.id } });
  const def = settings?.defaultPackage ?? "STANDARD";
  return (
    <>
      <PageHeader title="New candidate" subtitle="We send them a consent link on SMS. Checks start once they share their documents." crumbs={[{ href: "/bgv/candidates", label: "Candidates" }]} />
      <ActionForm action={createCandidate} className="grid max-w-[980px] gap-6 lg:grid-cols-[1fr_1.1fr]" resetOnSuccess={false}>
        <section className="card space-y-4 p-6">
          <div><label className="label" htmlFor="name">Full name</label><input id="name" name="name" className="input" required autoComplete="off" placeholder="Rohan Mehta" /></div>
          <div><label className="label" htmlFor="phone">Mobile</label><input id="phone" name="phone" className="input" required inputMode="tel" placeholder="+91 98200 31457" /></div>
          <div><label className="label" htmlFor="email">Email <span className="text-muted-2">(optional)</span></label><input id="email" name="email" type="email" className="input" /></div>
          <div><label className="label" htmlFor="role">Role</label><input id="role" name="role" className="input" required placeholder="Store Manager" /></div>
          <div><label className="label" htmlFor="jd">Joining date</label><input id="jd" name="joiningDate" type="date" className="input" /></div>
        </section>
        <section className="space-y-3" aria-labelledby="pk">
          <h2 id="pk" className="text-xl">Package</h2>
          {(Object.keys(PACKAGES) as PackageKey[]).map((k) => (
            <label key={k} className="choice items-start">
              <input type="radio" name="package" value={k} defaultChecked={k === def} className="mt-1 h-5 w-5 accent-[#1f9bb4]" />
              <span className="flex-1">
                <span className="flex items-baseline justify-between gap-2"><span className="text-lg text-ink">{PACKAGES[k].name}</span><span className="text-sm text-muted">{PACKAGES[k].hint}</span></span>
                <span className="mt-1 block text-sm text-muted">{PACKAGES[k].checks.map((t) => CHECKS[t].label).join(" · ")}</span>
              </span>
            </label>
          ))}
          <button className="btn-primary mt-2 w-full text-lg">Send consent link</button>
          <p className="text-sm text-muted-2">The candidate gets an SMS{" "}(and email, if given) with a link valid for 7 days. We remind them automatically if they don&apos;t respond.</p>
        </section>
      </ActionForm>
    </>
  );
}
