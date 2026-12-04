import Link from "next/link";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/tokens";
import { AuthForm } from "@/components/auth-bits";
import { resetPassword } from "../../actions";

export const metadata = { title: "Choose a new password" };

export default async function ResetPassword({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const rec = await db.passwordReset.findUnique({ where: { tokenHash: sha256(token) }, include: { user: { select: { email: true } } } });
  if (!rec || rec.usedAt || rec.expiresAt < new Date()) {
    return (
      <>
        <h1 className="text-[30px] leading-tight">Link expired</h1>
        <p className="mt-2 text-muted">This password reset link has expired or was already used.</p>
        <Link href="/forgot-password" className="btn-primary mt-6 w-full">Get a new link</Link>
      </>
    );
  }
  return (
    <>
      <h1 className="text-[30px] leading-tight">Choose a new password</h1>
      <p className="mt-1.5 text-base text-muted">For {rec.user.email}. You&apos;ll be signed out on all other devices.</p>
      <AuthForm action={resetPassword} submit="Save password and sign in" pendingLabel="Saving…">
        <input type="hidden" name="token" value={token} />
        <div>
          <label className="label" htmlFor="password">New password</label>
          <input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
          <p className="mt-1 text-sm text-muted-2">At least 8 characters.</p>
        </div>
        <div>
          <label className="label" htmlFor="confirm">Type it again</label>
          <input className="input" id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
        </div>
      </AuthForm>
    </>
  );
}
