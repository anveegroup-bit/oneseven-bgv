"use client";

import Link from "next/link";
import { useState } from "react";
import { useFormAction } from "@/components/action-form";
import { FormError } from "@/components/ui";
import { requestLoginCode, verifyLoginCode } from "../../actions";

export default function CodeLoginPage() {
  const [email, setEmail] = useState("");
  const [sent, send, sending] = useFormAction(requestLoginCode);
  const [checked, verify, verifying] = useFormAction(verifyLoginCode);
  const step2 = !!sent?.info;
  return (
    <>
      <h1 className="text-[30px] leading-tight">Sign in with a code</h1>
      <p className="mt-1.5 text-base text-muted">We&apos;ll email you a 6-digit code. No password needed.</p>
      {!step2 ? (
        <form onSubmit={send} className="mt-6 space-y-4">
          <FormError message={sent?.error} />
          <div>
            <label className="label" htmlFor="email">Work email</label>
            <input className="input" id="email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <button className="btn-primary w-full" disabled={sending}>{sending ? "Sending…" : "Send code"}</button>
        </form>
      ) : (
        <form onSubmit={verify} className="mt-6 space-y-4">
          <p role="status" className="rounded-[10px] border border-ok/30 bg-ok/10 px-3.5 py-2.5 text-[15px] text-ok">{sent.info}</p>
          <FormError message={checked?.error} />
          <input type="hidden" name="email" value={email} />
          <div>
            <label className="label" htmlFor="code">6-digit code sent to {email}</label>
            <input
              className="input text-center text-2xl tracking-[0.5em]"
              id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required autoFocus
            />
          </div>
          <button className="btn-primary w-full" disabled={verifying}>{verifying ? "Checking…" : "Sign in"}</button>
          <button type="button" className="link w-full cursor-pointer text-sm" onClick={() => location.reload()}>Use a different email or resend</button>
        </form>
      )}
      <p className="mt-6 text-muted"><Link className="link" href="/login">Sign in with a password instead</Link></p>
    </>
  );
}
