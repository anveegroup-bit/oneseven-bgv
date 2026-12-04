import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { InfoForm } from "@/components/info-form";
import { PageHeader } from "@/components/ui";
import { changePassword, updateProfile } from "../actions";

export const metadata = { title: "Your profile" };

export default async function Profile() {
  const s = await requireSession();
  const u = await db.user.findUniqueOrThrow({ where: { id: s.user.id }, select: { name: true, email: true, phone: true } });
  return (
    <>
      <PageHeader eyebrow="Settings" title="Your profile" subtitle={u.email} />
      <div className="grid max-w-4xl gap-6 lg:grid-cols-2">
        <section className="card p-[22px]" aria-labelledby="p-h">
          <h2 id="p-h" className="mb-4 text-xl">Details</h2>
          <InfoForm action={updateProfile} reset={false} className="space-y-4">
            <div><label className="label" htmlFor="name">Full name</label><input className="input" id="name" name="name" required defaultValue={u.name} autoComplete="name" /></div>
            <div><label className="label" htmlFor="phone">Phone</label><input className="input" id="phone" name="phone" type="tel" defaultValue={u.phone ?? ""} autoComplete="tel" placeholder="+91" /></div>
            <div><label className="label" htmlFor="em">Email</label><input className="input opacity-70" id="em" value={u.email} readOnly /></div>
            <button className="btn-primary">Save details</button>
          </InfoForm>
        </section>
        <section className="card p-[22px]" aria-labelledby="pw-h">
          <h2 id="pw-h" className="mb-4 text-xl">Change password</h2>
          <InfoForm action={changePassword} className="space-y-4">
            <div><label className="label" htmlFor="current">Current password</label><input className="input" id="current" name="current" type="password" autoComplete="current-password" required /></div>
            <div><label className="label" htmlFor="password">New password</label><input className="input" id="password" name="password" type="password" autoComplete="new-password" minLength={8} required /></div>
            <div><label className="label" htmlFor="confirm">Type it again</label><input className="input" id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required /></div>
            <button className="btn-primary">Change password</button>
          </InfoForm>
        </section>
      </div>
    </>
  );
}
