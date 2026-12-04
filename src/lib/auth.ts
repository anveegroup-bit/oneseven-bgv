import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { Role } from "@prisma/client";
import { db } from "./db";

const COOKIE = "os_session";
const SESSION_DAYS = 14;

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 12);
}

export async function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

export async function createSession(userId: string, organizationId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5);
  await db.session.create({ data: { id: hashToken(token), userId, organizationId, expiresAt } });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: hashToken(token) } });
  jar.delete(COOKIE);
}

export type SessionCtx = {
  user: { id: string; name: string; email: string };
  org: { id: string; name: string };
  role: Role;
  appKeys: string[];
};

export async function getSession(): Promise<SessionCtx | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const s = await db.session.findUnique({
    where: { id: hashToken(token) },
    include: { user: true },
  });
  if (!s || s.expiresAt < new Date()) return null;
  const m = await db.membership.findUnique({
    where: { userId_organizationId: { userId: s.userId, organizationId: s.organizationId } },
    include: { organization: { include: { subscriptions: { where: { status: { not: "CANCELLED" } } } } } },
  });
  if (!m) return null;
  return {
    user: { id: s.user.id, name: s.user.name, email: s.user.email },
    org: { id: m.organization.id, name: m.organization.name },
    role: m.role,
    appKeys: m.organization.subscriptions.map((x) => x.appKey),
  };
}

/** Use in every server page/action. Redirects to /login when signed out. */
export async function requireSession(opts: { app?: string; roles?: Role[] } = {}): Promise<SessionCtx> {
  const s = await getSession();
  if (!s) redirect("/login");
  if (opts.app && !s.appKeys.includes(opts.app)) redirect("/login");
  if (opts.roles && !opts.roles.includes(s.role)) redirect("/bgv?notice=denied");
  return s;
}

export const canManage = (r: Role) => r === "OWNER" || r === "ADMIN" || r === "MANAGER";
export const canAdmin = (r: Role) => r === "OWNER" || r === "ADMIN";
export const canEdit = (r: Role) => r !== "VIEWER";

export async function audit(ctx: SessionCtx, action: string, entity: string, entityId?: string, detail?: object) {
  await db.auditLog.create({
    data: { organizationId: ctx.org.id, userId: ctx.user.id, action, entity, entityId, detail },
  });
}
