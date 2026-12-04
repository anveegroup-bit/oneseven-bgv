import { canAdmin, requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { date } from "@/lib/format";
import { InfoForm } from "@/components/info-form";
import { PageHeader } from "@/components/ui";
import { changeRole, inviteMember, removeMember, resendInvite, revokeInvite } from "../actions";

export const metadata = { title: "Team" };

const ROLES = [
  { key: "ADMIN", label: "Admin", help: "Everything, including team, integrations and decisions" },
  { key: "MANAGER", label: "Manager", help: "HR manager: clears or rejects candidates" },
  { key: "AGENT", label: "Agent", help: "Recruiter: adds candidates and runs checks" },
  { key: "VIEWER", label: "Viewer", help: "Read only" },
];
const roleLabel = (r: string) => r.charAt(0) + r.slice(1).toLowerCase();

export default async function Team() {
  const s = await requireSession();
  const admin = canAdmin(s.role);
  const [members, invites] = await Promise.all([
    db.membership.findMany({ where: { organizationId: s.org.id }, orderBy: { createdAt: "asc" }, include: { user: { select: { name: true, email: true } } } }),
    admin ? db.invite.findMany({ where: { organizationId: s.org.id, acceptedAt: null }, orderBy: { createdAt: "desc" } }) : Promise.resolve([]),
  ]);
  const now = new Date();
  return (
    <>
      <PageHeader eyebrow="Settings" title="Team" subtitle={`People who can sign in to ${s.org.name}.`} />
      <div className={`grid grid-cols-1 gap-6 ${admin ? "lg:grid-cols-[1fr_340px]" : ""}`}>
        <div className="min-w-0 space-y-6">
          <div className="card relative overflow-x-auto">
            <table className="w-full min-w-[560px]">
              <thead className="border-b border-line bg-soft">
                <tr><th className="th">Name</th><th className="th">Role</th><th className="th">Joined</th><th className="th"><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {members.map((m) => {
                  const locked = !admin || m.role === "OWNER" || m.userId === s.user.id;
                  return (
                    <tr key={m.id}>
                      <td className="td"><span className="text-ink">{m.user.name}</span><span className="block text-xs text-muted-2">{m.user.email}</span></td>
                      <td className="td">
                        {locked ? roleLabel(m.role) : (
                          <form action={changeRole} className="flex gap-2">
                            <input type="hidden" name="membershipId" value={m.id} />
                            <label className="sr-only" htmlFor={`role-${m.id}`}>Role for {m.user.name}</label>
                            <select className="input min-h-9 py-1" id={`role-${m.id}`} name="role" defaultValue={m.role}>
                              {ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                            </select>
                            <button className="btn-secondary min-h-9 px-3 py-1 text-sm">Save</button>
                          </form>
                        )}
                      </td>
                      <td className="td">{date(m.createdAt)}</td>
                      <td className="td text-right">
                        {!locked && (
                          <form action={removeMember}>
                            <input type="hidden" name="membershipId" value={m.id} />
                            <button className="cursor-pointer text-sm text-bad hover:underline">Remove</button>
                          </form>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {admin && invites.length > 0 && (
            <section className="card relative overflow-x-auto" aria-labelledby="inv-h">
              <h2 id="inv-h" className="px-[22px] pt-5 pb-3 text-xl">Pending invitations</h2>
              <table className="w-full min-w-[560px]">
                <thead className="border-y border-line bg-soft">
                  <tr><th className="th">Email</th><th className="th">Role</th><th className="th">Status</th><th className="th"><span className="sr-only">Actions</span></th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {invites.map((i) => (
                    <tr key={i.id}>
                      <td className="td"><span className="text-ink">{i.email}</span>{i.name && <span className="block text-xs text-muted-2">{i.name}</span>}</td>
                      <td className="td">{roleLabel(i.role)}</td>
                      <td className="td">{i.expiresAt < now ? <span className="text-bad">Expired</span> : `Expires ${date(i.expiresAt)}`}</td>
                      <td className="td">
                        <div className="flex justify-end gap-4">
                          <form action={resendInvite}><input type="hidden" name="inviteId" value={i.id} /><button className="link cursor-pointer text-sm">Resend</button></form>
                          <form action={revokeInvite}><input type="hidden" name="inviteId" value={i.id} /><button className="cursor-pointer text-sm text-bad hover:underline">Revoke</button></form>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>

        {admin && (
          <section className="card self-start p-[22px]" aria-labelledby="add-h">
            <h2 id="add-h" className="mb-1 text-xl">Invite someone</h2>
            <p className="mb-4 text-sm text-muted">They&apos;ll get an email with a link to join. The link works for 7 days.</p>
            <InfoForm action={inviteMember} className="space-y-3">
              <div><label className="label" htmlFor="email">Email</label><input className="input" id="email" name="email" type="email" required /></div>
              <div><label className="label" htmlFor="name">Name (optional)</label><input className="input" id="name" name="name" /></div>
              <div>
                <label className="label" htmlFor="role">Role</label>
                <select className="input" id="role" name="role" defaultValue="AGENT">
                  {ROLES.map((r) => <option key={r.key} value={r.key}>{r.label} – {r.help}</option>)}
                </select>
              </div>
              <button className="btn-primary w-full">Send invitation</button>
            </InfoForm>
          </section>
        )}
      </div>
    </>
  );
}
