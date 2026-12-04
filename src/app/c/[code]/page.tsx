import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { AppLockup } from "@/components/ui";
import { consentText } from "@/lib/bgv-db";
import { date } from "@/lib/format";
import { ConsentForm } from "../consent-form";
import { submitConsent } from "../actions";

export const metadata = { title: "Verify your profile", robots: { index: false } };

/** What the candidate opens from the SMS / WhatsApp link. No login: the link itself is the key. */
export default async function CandidatePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const c = await db.candidate.findUnique({ where: { code }, include: { organization: true, checks: true } });
  if (!c) notFound();
  const first = c.name.split(" ")[0];
  const expired = c.status === "INVITED" && c.linkExpiresAt < new Date();
  return (
    <div className="min-h-screen bg-soft">
      <header className="border-b border-line bg-bg">
        <div className="mx-auto max-w-[720px] px-5 py-3.5"><AppLockup appKey="bgv" name="Employee BGV" size="sm" /></div>
      </header>
      <main className="mx-auto max-w-[720px] px-5 py-8">
        {c.status === "INVITED" && !expired && (
          <>
            <p className="eyebrow">{c.organization.name}</p>
            <h1 className="mt-2 text-[clamp(28px,6vw,38px)] leading-tight">{first}, verify your profile</h1>
            <p className="mt-2 text-[17px] text-muted">For your role as {c.role}{c.joiningDate ? `, joining ${date(c.joiningDate)}` : ""}. It takes about 3 minutes.</p>
            {c.demo && <p className="mt-4 rounded-[10px] border border-amber-300/30 bg-amber-400/10 px-4 py-2 text-sm text-amber-200">Demo site: please don&apos;t enter real documents. DigiLocker and liveness are simulated.</p>}
            <div className="mt-6">
              <ConsentForm action={submitConsent.bind(null, code)} firstName={first} fullName={c.name} orgName={c.organization.name} pkg={c.package} demo={c.demo} consent={consentText(c.organization.name)} />
            </div>
          </>
        )}
        {expired && (
          <div className="card p-6"><h1 className="text-2xl">This link has expired</h1><p className="mt-2 text-muted">Ask {c.organization.name} to send you a new one.</p></div>
        )}
        {c.status === "CANCELLED" && (
          <div className="card p-6"><h1 className="text-2xl">This verification was cancelled</h1><p className="mt-2 text-muted">Contact {c.organization.name} if you think this is a mistake.</p></div>
        )}
        {(c.status === "CHECKING" || c.status === "COMPLETED") && (
          <div className="card p-6 text-center">
            <p className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-ok/15 text-3xl text-ok" aria-hidden="true">✓</p>
            <h1 className="mt-4 text-2xl">Thanks, {first}. You&apos;re done.</h1>
            <p className="mt-2 text-muted">Consent signed {c.consentAt ? date(c.consentAt) : ""}. {c.organization.name} will contact you if anything needs a second look.</p>
          </div>
        )}
        <p className="mt-8 text-center text-xs text-muted-2">Checks run only with your consent, using authorised sources, in line with India&apos;s Digital Personal Data Protection Act, 2023.</p>
      </main>
    </div>
  );
}
