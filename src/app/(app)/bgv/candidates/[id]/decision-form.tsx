"use client";

import { InfoForm } from "@/components/info-form";
import type { ActionState } from "@/components/action-form";

export function DecisionForm({ action, current }: { action: (s: ActionState, fd: FormData) => Promise<ActionState>; current: string | null }) {
  return (
    <InfoForm action={action} reset={false} className="space-y-3">
      <fieldset className="grid gap-2 sm:grid-cols-3">
        <legend className="label">Your decision</legend>
        {[["CLEARED", "Cleared to join"], ["ON_HOLD", "On hold"], ["NOT_CLEARED", "Not cleared"]].map(([v, l]) => (
          <label key={v} className="choice py-3"><input type="radio" name="decision" value={v} defaultChecked={current === v} className="h-4 w-4 accent-[#1f9bb4]" />{l}</label>
        ))}
      </fieldset>
      <div><label className="label" htmlFor="note">Note <span className="text-muted-2">(needed unless the report is clear)</span></label><textarea id="note" name="note" rows={2} className="input" placeholder="Spoke to Rohan: weekend part-time role at QuickServe, ended Nov 2026. Offer letter seen." /></div>
      <button className="btn-primary">Save decision</button>
    </InfoForm>
  );
}
