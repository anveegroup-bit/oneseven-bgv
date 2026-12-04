"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { FormError } from "./ui";

export type ActionState = { error?: string; ok?: number; info?: string } | undefined;

/**
 * Like useActionState, but submits via onSubmit so React does NOT clear the fields
 * when the server returns a validation error. The clicked submit button's name/value is kept.
 */
export function useFormAction(action: (state: ActionState, fd: FormData) => Promise<ActionState>) {
  const [state, dispatch, pending] = useActionState<ActionState, FormData>(action, undefined);
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const fd = new FormData(e.currentTarget, submitter);
    startTransition(() => dispatch(fd));
  };
  return [state, onSubmit, pending] as const;
}

/** A form bound to a server action that returns { error } or { ok }. Resets itself only on success. */
export function ActionForm({
  action, children, className, resetOnSuccess = true,
}: {
  action: (state: ActionState, fd: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, onSubmit, pending] = useFormAction(action);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form ref={ref} onSubmit={onSubmit} className={className} aria-busy={pending}>
      <FormError message={state?.error} />
      <fieldset disabled={pending} className="contents">{children}</fieldset>
    </form>
  );
}
