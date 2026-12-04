"use client";

import Link from "next/link";
import { useFormAction } from "@/components/action-form";
import { signup } from "../actions";
import { FormError } from "@/components/ui";

export default function SignupPage() {
  const [state, action, pending] = useFormAction(signup);
  return (
    <>
      <h1 className="text-[30px] leading-tight">Create your account</h1>
      <p className="mt-1.5 text-base text-muted">Start with a free trial of oneSEVEN Capital.</p>
      <form onSubmit={action} className="mt-6 space-y-4">
        <FormError message={state?.error} />
        <div>
          <label className="label" htmlFor="name">Full name</label>
          <input className="input" id="name" name="name" autoComplete="name" required />
        </div>
        <div>
          <label className="label" htmlFor="organisation">Organisation</label>
          <input className="input" id="organisation" name="organisation" autoComplete="organization" required />
        </div>
        <div>
          <label className="label" htmlFor="email">Work email</label>
          <input className="input" id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div>
          <label className="label" htmlFor="phone">Phone (optional)</label>
          <input className="input" id="phone" name="phone" type="tel" autoComplete="tel" placeholder="+91" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
          <p className="mt-1 text-xs text-muted-2">At least 8 characters.</p>
        </div>
        <button className="btn-primary w-full" disabled={pending}>{pending ? "Creating account…" : "Create account"}</button>
      </form>
      <p className="mt-6 text-sm text-muted">
        Already have an account? <Link className="link" href="/login">Sign in</Link>
      </p>
    </>
  );
}
