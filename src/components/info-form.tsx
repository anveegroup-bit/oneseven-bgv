"use client";

import { useEffect, useRef } from "react";
import { useFormAction, type ActionState } from "./action-form";
import { FormError } from "./ui";

/** Form that shows a green confirmation (state.info) on success. */
export function InfoForm({
  action, children, className, reset = true,
}: { action: (s: ActionState, fd: FormData) => Promise<ActionState>; children: React.ReactNode; className?: string; reset?: boolean }) {
  const [state, onSubmit, pending] = useFormAction(action);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok && reset) ref.current?.reset(); }, [state, reset]);
  return (
    <form ref={ref} onSubmit={onSubmit} className={className} aria-busy={pending}>
      <FormError message={state?.error} />
      {state?.info && <p role="status" className="rounded-[10px] border border-ok/30 bg-ok/10 px-3.5 py-2.5 text-[15px] text-ok">{state.info}</p>}
      <fieldset disabled={pending} className="contents">{children}</fieldset>
    </form>
  );
}
