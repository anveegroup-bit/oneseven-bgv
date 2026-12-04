import { requireSession, canAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { InfoForm } from "@/components/info-form";
import { ActionButton } from "@/components/action-button";
import { PACKAGES, type PackageKey } from "@/lib/bgv";
import { providerMode } from "@/lib/bgv-db";
import { rotateSecret, saveIntegrations, testWebhook } from "../actions";

export const metadata = { title: "Integrations" };

const SAMPLE = `{
  "event": "candidate.completed",
  "candidate": {
    "name": "Rohan Mehta", "role": "Store Manager",
    "riskScore": 22, "verdict": "REVIEW", "decision": null,
    "checks": [{ "type": "UAN_EMPLOYMENT", "result": "REVIEW", "summary": "3 employers found" }, …]
  }
}`;

const VERIFY = `// Node.js: check the signature before trusting the body
const sig = createHmac("sha256", process.env.ONESEVEN_SECRET).update(rawBody).digest("hex");
if (req.headers["x-oneseven-signature"] !== "sha256=" + sig) return res.status(401).end();`;

export default async function Integrations() {
  const s = await requireSession({ app: "bgv" });
  const st = await db.bgvSettings.findUnique({ where: { organizationId: s.org.id } });
  const admin = canAdmin(s.role);
  const mode = providerMode();
  return (
    <>
      <PageHeader title="Integrations" subtitle="Send finished reports to your HRMS and Payroll, and choose the default package." />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-6" aria-labelledby="wh">
          <h2 id="wh" className="text-xl">Webhook</h2>
          <p className="mt-1 text-[15px] text-muted">We POST a signed JSON message when a report completes and when HR decides.</p>
          <InfoForm action={saveIntegrations} reset={false} className="mt-4 space-y-4">
            <div><label className="label" htmlFor="url">Your endpoint</label><input id="url" name="webhookUrl" className="input" defaultValue={st?.webhookUrl ?? ""} placeholder="https://hrms.example.com/hooks/bgv" disabled={!admin} /></div>
            <div>
              <label className="label" htmlFor="pkg">Default package</label>
              <select id="pkg" name="defaultPackage" className="input" defaultValue={st?.defaultPackage ?? "STANDARD"} disabled={!admin}>
                {(Object.keys(PACKAGES) as PackageKey[]).map((k) => <option key={k} value={k}>{PACKAGES[k].name}</option>)}
              </select>
            </div>
            {admin && <button className="btn-primary">Save</button>}
          </InfoForm>
          {st?.webhookSecret && admin && (
            <div className="mt-5 space-y-3 border-t border-line pt-5">
              <p className="label">Signing secret</p>
              <code className="block overflow-x-auto rounded-[10px] border border-line bg-bg p-3 text-sm text-ink-2">{st.webhookSecret}</code>
              <div className="flex flex-wrap gap-3">
                <ActionButton action={testWebhook}>Send a test</ActionButton>
                <ActionButton action={rotateSecret} confirm="Create a new secret? The old one stops working at once.">New secret</ActionButton>
              </div>
            </div>
          )}
          {!admin && <p className="mt-3 text-sm text-muted">Only an owner or admin can change these.</p>}
        </section>
        <section className="card space-y-4 p-6" aria-labelledby="fmt">
          <h2 id="fmt" className="text-xl">Message format</h2>
          <pre className="overflow-x-auto rounded-[10px] border border-line bg-bg p-3 text-[13px] leading-relaxed text-ink-2">{SAMPLE}</pre>
          <p className="text-[15px] text-muted">Header <code className="text-ink-2">X-OneSeven-Signature: sha256=…</code> is the HMAC-SHA256 of the raw body with your secret.</p>
          <pre className="overflow-x-auto rounded-[10px] border border-line bg-bg p-3 text-[13px] leading-relaxed text-ink-2">{VERIFY}</pre>
          <p className="text-[15px] text-muted">Prefer files? <a className="link" href="/bgv/reports/export">Download every candidate as CSV</a>.</p>
        </section>
        <section className="card p-6 lg:col-span-2" aria-labelledby="src">
          <h2 id="src" className="text-xl">Verification sources</h2>
          <p className="mt-2 text-[15px] text-muted">
            {mode === "demo" && "Demo site: results are simulated, so you can try every screen."}
            {mode === "relay" && "Connected: checks go to your verification partner through BGV_PROVIDER_URL."}
            {mode === "manual" && "No verification partner connected. Checks wait in Checks for HR to verify by hand. To run them automatically, connect a licensed partner (DigiLocker, NSDL PAN, EPFO, eCourts) through BGV_PROVIDER_URL. See the README."}
          </p>
        </section>
      </div>
    </>
  );
}
