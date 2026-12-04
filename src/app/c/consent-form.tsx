"use client";

import { useState } from "react";
import { useFormAction, type ActionState } from "@/components/action-form";
import { FormError } from "@/components/ui";

type Props = {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  firstName: string;
  fullName: string;
  orgName: string;
  pkg: "INSTANT_ID" | "STANDARD" | "COMPREHENSIVE";
  demo: boolean;
  consent: string;
};

function Step({ n, title, children, hint }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-5 sm:p-6" aria-labelledby={`s${n}`}>
      <div className="flex items-center gap-3">
        <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-pay/20 text-focus">{n}</span>
        <h2 id={`s${n}`} className="text-xl text-ink">{title}</h2>
      </div>
      {hint && <p className="mt-2 text-[15px] text-muted">{hint}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

export function ConsentForm({ action, firstName, fullName, orgName, pkg, demo, consent }: Props) {
  const [state, onSubmit, pending] = useFormAction(action);
  const [dl, setDl] = useState(demo);
  const [preview, setPreview] = useState<string | null>(null);
  const [loc, setLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [locMsg, setLocMsg] = useState("");
  const [jobs, setJobs] = useState(1);
  const full = pkg !== "INSTANT_ID";

  return (
    <form onSubmit={onSubmit} className="space-y-5" aria-busy={pending}>
      <fieldset disabled={pending} className="contents">
        <Step n={1} title="Share your ID" hint={demo ? "Aadhaar and PAN come straight from DigiLocker, so you don't need to upload anything." : "Type your details exactly as on your documents. We never ask for your full Aadhaar number."}>
          {demo && (
            <label className="choice">
              <input type="checkbox" name="digilocker" checked={dl} onChange={(e) => setDl(e.target.checked)} className="h-5 w-5 accent-[#1f9bb4]" />
              <span><span className="block text-ink">Share from DigiLocker</span><span className="text-sm text-muted">Aadhaar and PAN · simulated on this demo site</span></span>
            </label>
          )}
          {!dl && (
            <div className="grid gap-4 sm:grid-cols-3">
              <div><label className="label" htmlFor="pan">PAN</label><input id="pan" name="pan" className="input uppercase" placeholder="ABCDE1234F" maxLength={10} autoComplete="off" /></div>
              <div><label className="label" htmlFor="a4">Aadhaar, last 4 digits</label><input id="a4" name="aadhaarLast4" className="input" inputMode="numeric" maxLength={4} placeholder="1234" /></div>
              <div><label className="label" htmlFor="dob">Date of birth</label><input id="dob" name="dob" type="date" className="input" /></div>
            </div>
          )}
        </Step>

        <Step n={2} title="Take a selfie" hint="Look at the camera in good light. We match it with your ID photo.">
          <label className="choice flex-col items-start">
            <span className="text-ink">{preview ? "Retake selfie" : "Open camera"}</span>
            <input
              name="selfie" type="file" accept="image/jpeg,image/png,image/webp" capture="user" required className="text-sm text-muted file:mr-3 file:rounded-md file:border-0 file:bg-pay/20 file:px-3 file:py-1.5 file:text-ink"
              onChange={(e) => { const f = e.target.files?.[0]; setPreview(f ? URL.createObjectURL(f) : null); }}
            />
          </label>
          {preview && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Your selfie" className="h-36 w-36 rounded-full border-2 border-pay object-cover" />
          )}
          <p className="text-sm text-muted-2">{demo ? "Liveness check: simulated on this demo site." : "Your photo is used only for this verification."}</p>
        </Step>

        <Step n={3} title="Work and education" hint="List your jobs, latest first. We check them against your EPFO (PF) records with your UAN.">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="uan">UAN (PF account number)</label><input id="uan" name="uan" className="input" inputMode="numeric" maxLength={14} placeholder="12 digits · leave empty if never had PF" /></div>
            <div><label className="label" htmlFor="dl">Driving licence number <span className="text-muted-2">(optional)</span></label><input id="dl" name="dlNumber" className="input uppercase" placeholder="MH02 20190012345" /></div>
          </div>
          {Array.from({ length: jobs }, (_, i) => (
            <div key={i} className="grid gap-3 rounded-[12px] border border-line p-3 sm:grid-cols-[1fr_150px_150px]">
              <div><label className="label" htmlFor={`j${i}`}>Employer {i + 1}</label><input id={`j${i}`} name={`job${i}Employer`} className="input" placeholder="Company name" /></div>
              <div><label className="label" htmlFor={`j${i}f`}>From</label><input id={`j${i}f`} name={`job${i}From`} type="month" className="input" /></div>
              <div><label className="label" htmlFor={`j${i}t`}>To <span className="text-muted-2">(empty = now)</span></label><input id={`j${i}t`} name={`job${i}To`} type="month" className="input" /></div>
            </div>
          ))}
          {jobs < 4 && <button type="button" className="link text-[15px]" onClick={() => setJobs(jobs + 1)}>+ Add another employer</button>}
          {full && (
            <div className="grid gap-4 sm:grid-cols-[1fr_1fr_110px]">
              <div><label className="label" htmlFor="deg">Highest qualification</label><input id="deg" name="degree" className="input" placeholder="B.Com" /></div>
              <div><label className="label" htmlFor="uni">University / board</label><input id="uni" name="university" className="input" placeholder="University of Mumbai" /></div>
              <div><label className="label" htmlFor="yr">Year</label><input id="yr" name="year" className="input" inputMode="numeric" maxLength={4} placeholder="2019" /></div>
            </div>
          )}
          {pkg === "COMPREHENSIVE" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className="label" htmlFor="rn">Reference: former manager</label><input id="rn" name="refName" className="input" placeholder="Name" /></div>
              <div><label className="label" htmlFor="rp">Their mobile</label><input id="rp" name="refPhone" className="input" inputMode="tel" placeholder="98XXXXXXXX" /></div>
              <div><label className="label" htmlFor="rc">Company</label><input id="rc" name="refCompany" className="input" /></div>
              <div><label className="label" htmlFor="rd">Their role</label><input id="rd" name="refDesignation" className="input" placeholder="Store Head" /></div>
            </div>
          )}
        </Step>

        <Step n={4} title="Current address" hint="Add your location while at home for the digital address check.">
          <div><label className="label" htmlFor="ad">Address</label><input id="ad" name="addressLine" className="input" placeholder="Flat, building, street, area" required /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="ct">City</label><input id="ct" name="city" className="input" required /></div>
            <div><label className="label" htmlFor="pc">PIN code</label><input id="pc" name="pincode" className="input" inputMode="numeric" maxLength={6} required /></div>
          </div>
          <input type="hidden" name="lat" value={loc?.lat ?? ""} />
          <input type="hidden" name="lng" value={loc?.lng ?? ""} />
          <button
            type="button" className="btn-secondary"
            onClick={() => {
              if (!navigator.geolocation) return setLocMsg("Location isn't available on this phone.");
              setLocMsg("Getting your location…");
              navigator.geolocation.getCurrentPosition(
                (p) => { setLoc({ lat: Math.round(p.coords.latitude * 1e5) / 1e5, lng: Math.round(p.coords.longitude * 1e5) / 1e5 }); setLocMsg("Location added."); },
                () => setLocMsg("Location not shared. You can still submit."),
                { timeout: 10000 },
              );
            }}
          >
            Add my location
          </button>
          {locMsg && <p role="status" className="text-sm text-muted">{locMsg}</p>}
        </Step>

        <Step n={5} title="Sign your consent">
          <p className="rounded-[10px] border border-line bg-bg p-4 text-[15px] leading-relaxed text-ink-2">{consent}</p>
          <label className="flex items-start gap-3 text-[15px] text-ink">
            <input type="checkbox" name="agree" className="mt-1 h-5 w-5 flex-none accent-[#1f9bb4]" />
            I, {fullName}, agree to the above and confirm the details I have shared are true.
          </label>
          <div><label className="label" htmlFor="sig">Type your full name to sign</label><input id="sig" name="consentName" className="input" autoComplete="name" placeholder={fullName} /></div>
        </Step>

        <FormError message={state?.error} />
        <button className="btn-primary w-full text-lg" disabled={pending}>{pending ? "Submitting…" : "Submit"}</button>
        <p className="text-center text-sm text-muted-2">Sent by {orgName} through oneSEVEN Employee BGV. Thanks, {firstName}.</p>
      </fieldset>
    </form>
  );
}
