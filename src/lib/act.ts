import "server-only";
import { unstable_rethrow } from "next/navigation";
import type { Role } from "@prisma/client";
import { requireSession, type SessionCtx } from "./auth";

export type ActionState = { error?: string; ok?: number; info?: string } | undefined;

export class UserError extends Error {}

/** Runs a server action for the given roles; turns UserError into { error } and lets redirects through. */
export async function act(roles: Role[], fn: (s: SessionCtx) => Promise<ActionState | void>): Promise<ActionState> {
  try {
    const s = await requireSession({ app: "bgv" });
    if (!roles.includes(s.role)) return { error: "Your role can't do this. Ask an admin." };
    return (await fn(s)) ?? { ok: Date.now() };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof UserError) return { error: e.message };
    console.error(e);
    return { error: "Something went wrong. Please try again." };
  }
}

export const ADMINS: Role[] = ["OWNER", "ADMIN"];
export const DECIDERS: Role[] = ["OWNER", "ADMIN", "MANAGER"];
export const RECRUITERS: Role[] = ["OWNER", "ADMIN", "MANAGER", "AGENT"];
