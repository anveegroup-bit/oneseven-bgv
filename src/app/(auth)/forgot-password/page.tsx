import Link from "next/link";
import { AuthForm } from "@/components/auth-bits";
import { requestPasswordReset } from "../actions";

export const metadata = { title: "Forgot password" };

export default function ForgotPassword() {
  return (
    <>
      <h1 className="text-[30px] leading-tight">Reset your password</h1>
      <p className="mt-1.5 text-base text-muted">Enter your work email and we&apos;ll send you a link to choose a new password.</p>
      <AuthForm action={requestPasswordReset} submit="Send reset link" pendingLabel="Sending…" hideOnInfo>
        <div>
          <label className="label" htmlFor="email">Work email</label>
          <input className="input" id="email" name="email" type="email" autoComplete="email" required />
        </div>
      </AuthForm>
      <p className="mt-6 text-muted"><Link className="link" href="/login">Back to sign in</Link></p>
    </>
  );
}
