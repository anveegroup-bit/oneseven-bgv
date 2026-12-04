import Link from "next/link";
import { db } from "@/lib/db";
import { sha256 } from "@/lib/tokens";
import { getSession } from "@/lib/auth";
import { AuthForm } from "@/components/auth-bits";
import { acceptInvite } from "../../actions";

export const metadata = { title: "Join your team" };

export default async function AcceptInvite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = await db.invite.findUnique({ where: { tokenHash: sha256(token) }, include: { organization: { select: { name: true } } } });
  if (!inv || inv.acceptedAt || inv.expiresAt < new Date()) {
    return (
      <>
        <h1 className="text-[30px] leading-tight">Invitation expired</h1>
        <p className="mt-2 text-muted">This invitation has expired or was already used. Ask your admin to send a new one.</p>
        <Link href="/login" className="btn-secondary mt-6 w-full">Go to sign in</Link>
      </>
    );
  }
  const existing = await db.user.findUnique({ where: { email: inv.email }, select: { id: true, name: true } });
  const session = await getSession();
  const signedInAsThem = existing && session?.user.id === existing.id;
  const role = inv.role.charAt(0) + inv.role.slice(1).toLowerCase();
  return (
    <>
      <p className="eyebrow">Invitation</p>
      <h1 className="mt-2 text-[30px] leading-tight">Join {inv.organization.name}</h1>
      <p className="mt-1.5 text-base text-muted">You&apos;ve been invited as {/^[AEIOU]/.test(role) ? "an" : "a"} {role} using {inv.email}.</p>
      <AuthForm action={acceptInvite} submit={`Join ${inv.organization.name}`} pendingLabel="Joining…">
        <input type="hidden" name="token" value={token} />
        {existing ? (
          signedInAsThem ? (
            <p className="text-[15px] text-ink-2">You&apos;re signed in as {existing.name}.</p>
          ) : (
            <div>
              <label className="label" htmlFor="password">Your oneSEVEN password</label>
              <input className="input" id="password" name="password" type="password" autoComplete="current-password" required />
              <p className="mt-1 text-sm text-muted-2">You already have a oneSEVEN login for this email.</p>
            </div>
          )
        ) : (
          <>
            <div>
              <label className="label" htmlFor="name">Full name</label>
              <input className="input" id="name" name="name" autoComplete="name" required defaultValue={inv.name ?? ""} />
            </div>
            <div>
              <label className="label" htmlFor="password">Choose a password</label>
              <input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
              <p className="mt-1 text-sm text-muted-2">At least 8 characters.</p>
            </div>
          </>
        )}
      </AuthForm>
    </>
  );
}
