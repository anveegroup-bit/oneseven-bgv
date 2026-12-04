"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useFormAction } from "@/components/action-form";
import { FormError } from "@/components/ui";
import { requestPhoneCode, verifyPhoneCode } from "../../actions";
import { formatMobile, normalizeMobile } from "@/lib/mobile";

/** Mobile number + 6-digit OTP, as in the app video. */
export default function MobileLogin() {
  const [mobile, setMobile] = useState("");
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const [sent, send, sending] = useFormAction(requestPhoneCode);
  const [checked, verify, verifying] = useFormAction(verifyPhoneCode);
  const step2 = !!sent?.info;

  function type(i: number, v: string) {
    const clean = v.replace(/\D/g, "");
    if (clean.length > 1) { // pasted the whole code
      const next = clean.slice(0, 6).split("");
      setDigits([0, 1, 2, 3, 4, 5].map((k) => next[k] ?? ""));
      boxes.current[Math.min(next.length, 5)]?.focus();
      return;
    }
    const d = [...digits]; d[i] = clean; setDigits(d);
    if (clean && i < 5) boxes.current[i + 1]?.focus();
  }

  return (
    <>
      {!step2 ? (
        <>
          <h1 className="text-[30px] leading-tight">Log in</h1>
          <p className="mt-1.5 text-base text-muted">Enter your mobile number. We&apos;ll send you a one-time code.</p>
          <form onSubmit={send} className="mt-6 space-y-4">
            <FormError message={sent?.error} />
            <div>
              <label className="label" htmlFor="mobile">Mobile number</label>
              <div className="flex"><span className="grid place-items-center rounded-l-[10px] border border-r-0 border-line-2 bg-soft px-3 text-muted">+91</span>
                <input className="input rounded-l-none text-lg tracking-wide" id="mobile" name="mobile" inputMode="tel" autoComplete="tel-national" required value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="98220 12345" /></div>
            </div>
            <button className="btn-primary w-full" disabled={sending}>{sending ? "Sending…" : "Send OTP"}</button>
          </form>
        </>
      ) : (
        <>
          <h1 className="text-[30px] leading-tight">Enter OTP</h1>
          <p className="mt-1.5 text-base text-muted">Sent to {normalizeMobile(mobile) ? formatMobile(normalizeMobile(mobile)!) : mobile}</p>
          <form onSubmit={verify} className="mt-6 space-y-4">
            <p role="status" className="rounded-[10px] border border-ok/30 bg-ok/10 px-3.5 py-2.5 text-[15px] text-ok">{sent.info}</p>
            <FormError message={checked?.error} />
            <input type="hidden" name="mobile" value={mobile} />
            <input type="hidden" name="code" value={digits.join("")} />
            <fieldset>
              <legend className="label">6-digit code</legend>
              <div className="flex justify-between gap-2">
                {digits.map((d, i) => (
                  <input key={i} ref={(el) => { boxes.current[i] = el; }} aria-label={`Digit ${i + 1}`} value={d} inputMode="numeric" autoComplete={i === 0 ? "one-time-code" : "off"}
                    autoFocus={i === 0} maxLength={i === 0 ? 6 : 1} onChange={(e) => type(i, e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Backspace" && !d && i > 0) boxes.current[i - 1]?.focus(); }}
                    className="input h-14 w-full px-0 text-center text-2xl" />
                ))}
              </div>
            </fieldset>
            <button className="btn-primary w-full" disabled={verifying || digits.join("").length !== 6}>{verifying ? "Checking…" : "Verify & continue"}</button>
            <button type="button" className="link w-full cursor-pointer text-sm" onClick={() => location.reload()}>Change number or resend</button>
          </form>
        </>
      )}
      <p className="mt-6 text-muted"><Link className="link" href="/login">Sign in with email instead</Link></p>
    </>
  );
}
