"use client";

import { useFormAction, type ActionState } from "./action-form";
import { FormError } from "./ui";

type Act = (s: ActionState, fd: FormData) => Promise<ActionState>;

/** Generic auth form: shows errors, and an info message on success. */
export function AuthForm({
  action, submit, pendingLabel, children, hideOnInfo = false,
}: { action: Act; submit: string; pendingLabel: string; children: React.ReactNode; hideOnInfo?: boolean }) {
  const [state, onSubmit, pending] = useFormAction(action);
  if (hideOnInfo && state?.info) {
    return <p role="status" className="rounded-[10px] border border-ok/30 bg-ok/10 px-3.5 py-3 text-[15px] text-ok">{state.info}</p>;
  }
  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4">
      <FormError message={state?.error} />
      {state?.info && <p role="status" className="rounded-[10px] border border-ok/30 bg-ok/10 px-3.5 py-2.5 text-[15px] text-ok">{state.info}</p>}
      {children}
      <button className="btn-primary w-full" disabled={pending}>{pending ? pendingLabel : submit}</button>
    </form>
  );
}
