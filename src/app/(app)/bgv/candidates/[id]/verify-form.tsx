"use client";

import { InfoForm } from "@/components/info-form";
import type { ActionState } from "@/components/action-form";

/** HR records the result of a check they verified themselves, with the evidence. */
export function VerifyForm({ action, label }: { action: (s: ActionState, fd: FormData) => Promise<ActionState>; label: string }) {
  return (
    <details className="mt-2">
      <summary className="link cursor-pointer text-sm">Verify {label.toLowerCase()}</summary>
      <InfoForm action={action} className="mt-3 grid gap-3 rounded-[12px] border border-line bg-bg p-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`r-${label}`}>Result</label>
          <select id={`r-${label}`} name="result" className="input" defaultValue="CLEAR">
            <option value="CLEAR">Clear</option><option value="REVIEW">Needs review</option><option value="RED_FLAG">Red flag</option>
          </select>
        </div>
        <div><label className="label" htmlFor={`s-${label}`}>What you found</label><input id={`s-${label}`} name="summary" className="input" placeholder="Verified with the university" /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor={`e-${label}`}>How you verified it</label><input id={`e-${label}`} name="evidence" className="input" placeholder="Called the registrar's office on 04 Dec; ref no. …" /></div>
        <button className="btn-primary sm:col-span-2">Save result</button>
      </InfoForm>
    </details>
  );
}
