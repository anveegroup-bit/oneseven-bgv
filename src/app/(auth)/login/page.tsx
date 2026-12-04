"use client";

import Link from "next/link";
import { useFormAction } from "@/components/action-form";
import { FormError } from "@/components/ui";
import { login } from "../actions";

export default function LoginPage() {
  const [state, action, pending] = useFormAction(login);
  return (
    <>
      <h1 className="text-[30px] leading-tight">Sign in</h1>
      <p className="mt-1.5 text-base text-muted">Welcome back to oneSEVEN.</p>
      <form onSubmit={action} className="mt-6 space-y-4">
        <FormError message={state?.error} />
        <div>
          <label className="label" htmlFor="email">Work email</label>
          <input className="input" id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div>
          <div className="flex items-baseline justify-between">
            <label className="label" htmlFor="password">Password</label>
            <Link className="link text-sm" href="/forgot-password">Forgot password?</Link>
          </div>
          <input className="input" id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
        <button className="btn-primary w-full" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
      </form>
      <div className="my-5 flex items-center gap-3 text-sm text-muted-2" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" />
      </div>
      <Link href="/login/mobile" className="btn-secondary w-full">Log in with mobile number</Link>
      <Link href="/login/code" className="link mt-3 block text-center text-sm">Email me a sign-in code</Link>
      <p className="mt-6 text-muted">
        New to oneSEVEN? <Link className="link" href="/signup">Create an account</Link>
      </p>
    </>
  );
}
