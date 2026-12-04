"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, canAdmin, hashPassword, requireSession, verifyPassword } from "@/lib/auth";
import { sendMail } from "@/lib/mailer";
import { appUrl } from "@/lib/app-url";
import { newToken, sha256 } from "@/lib/tokens";
import type { ActionState } from "@/components/action-form";

const ROLE = z.enum(["ADMIN", "MANAGER", "AGENT", "VIEWER"]);
const INVITE_DAYS = 7;

async function sendInviteEmail(to: string, orgName: string, inviter: string, role: string, token: string) {
  const link = `${await appUrl()}/invite/${token}`;
  await sendMail(
    to,
    `${inviter} invited you to ${orgName} on oneSEVEN`,
    `Hello,\n\n${inviter} has invited you to join ${orgName} on oneSEVEN as ${role.toLowerCase()}.\n\nAccept the invitation here (the link works for ${INVITE_DAYS} days):\n${link}\n\nIf you weren't expecting this, you can ignore this email.\n\noneSEVEN Technologies`,
  );
}

const inviteSchema = z.object({
  name: z.string().trim().max(120).optional().transform((v) => v || null),
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  role: ROLE,
});

export async function inviteMember(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const s = await requireSession();
    if (!canAdmin(s.role)) return { error: "Only owners and admins can invite people." };
    const p = inviteSchema.safeParse(Object.fromEntries(fd));
    if (!p.success) return { error: p.error.issues[0].message };
    const d = p.data;
    const already = await db.membership.findFirst({ where: { organizationId: s.org.id, user: { email: d.email } } });
    if (already) return { error: "This person is already in your team." };
    const token = newToken();
    await db.$transaction([
      // A new invite replaces any older open one for the same email.
      db.invite.deleteMany({ where: { organizationId: s.org.id, email: d.email, acceptedAt: null } }),
      db.invite.create({
        data: {
          organizationId: s.org.id, email: d.email, name: d.name, role: d.role, invitedById: s.user.id,
          tokenHash: sha256(token), expiresAt: new Date(Date.now() + INVITE_DAYS * 864e5),
        },
      }),
    ]);
    await sendInviteEmail(d.email, s.org.name, s.user.name, d.role, token);
    await audit(s, "invite.send", "invite", d.email, { role: d.role });
    revalidatePath("/settings/team");
    return { ok: Date.now(), info: `Invitation sent to ${d.email}.` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong." };
  }
}

export async function resendInvite(fd: FormData) {
  const s = await requireSession();
  if (!canAdmin(s.role)) return;
  const inv = await db.invite.findFirst({ where: { id: String(fd.get("inviteId")), organizationId: s.org.id, acceptedAt: null } });
  if (!inv) return;
  const token = newToken();
  await db.invite.update({ where: { id: inv.id }, data: { tokenHash: sha256(token), expiresAt: new Date(Date.now() + INVITE_DAYS * 864e5) } });
  await sendInviteEmail(inv.email, s.org.name, s.user.name, inv.role, token);
  await audit(s, "invite.resend", "invite", inv.email);
  revalidatePath("/settings/team");
}

export async function revokeInvite(fd: FormData) {
  const s = await requireSession();
  if (!canAdmin(s.role)) return;
  const res = await db.invite.deleteMany({ where: { id: String(fd.get("inviteId")), organizationId: s.org.id, acceptedAt: null } });
  if (res.count) await audit(s, "invite.revoke", "invite", String(fd.get("inviteId")));
  revalidatePath("/settings/team");
}

export async function changeRole(fd: FormData) {
  const s = await requireSession();
  if (!canAdmin(s.role)) return;
  const id = String(fd.get("membershipId"));
  const role = ROLE.parse(fd.get("role"));
  const m = await db.membership.findFirst({ where: { id, organizationId: s.org.id } });
  if (!m || m.role === "OWNER" || m.userId === s.user.id) return;
  await db.membership.update({ where: { id }, data: { role } });
  await audit(s, "member.role", "user", m.userId, { role });
  revalidatePath("/settings/team");
}

export async function removeMember(fd: FormData) {
  const s = await requireSession();
  if (!canAdmin(s.role)) return;
  const id = String(fd.get("membershipId"));
  const m = await db.membership.findFirst({ where: { id, organizationId: s.org.id } });
  if (!m || m.role === "OWNER" || m.userId === s.user.id) return;
  await db.$transaction([
    db.membership.delete({ where: { id } }),
    db.session.deleteMany({ where: { userId: m.userId, organizationId: s.org.id } }),
  ]);
  await audit(s, "member.remove", "user", m.userId);
  revalidatePath("/settings/team");
}

// ───────────── Your profile ─────────────

export async function updateProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  const p = z.object({
    name: z.string().trim().min(2, "Enter your full name.").max(120),
    phone: z.string().trim().regex(/^[0-9+()\s-]{10,20}$/, "Enter a valid phone number.").optional().or(z.literal("")),
  }).safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  await db.user.update({ where: { id: s.user.id }, data: { name: p.data.name, phone: p.data.phone || null } });
  revalidatePath("/", "layout");
  return { ok: Date.now(), info: "Profile saved." };
}

export async function changePassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("password") ?? "");
  if (next.length < 8) return { error: "New password must be at least 8 characters." };
  if (next !== fd.get("confirm")) return { error: "The two new passwords don't match." };
  const user = await db.user.findUniqueOrThrow({ where: { id: s.user.id } });
  if (!(await verifyPassword(current, user.passwordHash))) return { error: "Current password is incorrect." };
  const token = (await cookies()).get("os_session")?.value;
  await db.$transaction([
    db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next) } }),
    // Sign out other devices, keep this one.
    db.session.deleteMany({ where: { userId: user.id, NOT: { id: token ? sha256(token) : "" } } }),
  ]);
  await audit(s, "user.password", "user", user.id);
  return { ok: Date.now(), info: "Password changed. Other devices have been signed out." };
}
