import "server-only";
import { headers } from "next/headers";

/** Base URL for links in emails. Set APP_URL in production (e.g. https://app.oneseventech.in). */
export async function appUrl(): Promise<string> {
  const fixed = process.env.APP_URL || process.env.RENDER_EXTERNAL_URL; // Render sets the latter automatically
  if (fixed) return fixed.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
