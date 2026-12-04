import "server-only";
import nodemailer from "nodemailer";
import { db } from "./db";

/**
 * Sends email through SMTP when SMTP_URL is set (e.g. smtps://user:pass@smtp.example.com:465).
 * Without it, emails are only recorded in the OutboundEmail table and printed to the server log,
 * which is what development and tests use.
 */
const transport = process.env.SMTP_URL ? nodemailer.createTransport(process.env.SMTP_URL) : null;
const FROM = process.env.MAIL_FROM ?? "oneSEVEN <no-reply@oneseventech.in>";

export async function sendMail(to: string, subject: string, text: string) {
  if (!transport) {
    await db.outboundEmail.create({ data: { to, subject, text, status: "logged" } });
    console.log(`[mail] to=${to} subject="${subject}"\n${text}\n`);
    return;
  }
  try {
    await transport.sendMail({ from: FROM, to, subject, text });
    await db.outboundEmail.create({ data: { to, subject, text: redact(text), status: "sent" } });
  } catch (e) {
    await db.outboundEmail.create({ data: { to, subject, text: redact(text), status: "failed", error: String(e).slice(0, 500) } });
    throw new Error("We couldn't send the email. Please try again in a minute.");
  }
}

/** Don't keep live links or codes in the log once real email delivery is on. */
const redact = (t: string) => t.replace(/https?:\/\/\S+\/(invite|reset-password)\/\S+/g, "[link removed]").replace(/\b\d{6}\b/g, "[code]");

/**
 * Sends a text message when SMS_WEBHOOK_URL is set: we POST {"to": "+91…", "text": "…"} to it, so any SMS
 * provider (MSG91, Twilio, Gupshup…) can be connected with a small relay. Returns false when SMS isn't set up;
 * the message is then only recorded in the outbox.
 */
export async function sendSms(mobile10: string, text: string): Promise<boolean> {
  const to = `+91${mobile10}`;
  const url = process.env.SMS_WEBHOOK_URL;
  if (!url) {
    await db.outboundEmail.create({ data: { to: `sms:${to}`, subject: "SMS", text, status: "logged" } });
    console.log(`[sms] to=${to}\n${text}\n`);
    return false;
  }
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...(process.env.SMS_WEBHOOK_TOKEN ? { authorization: `Bearer ${process.env.SMS_WEBHOOK_TOKEN}` } : {}) },
    body: JSON.stringify({ to, text }),
  }).catch(() => null);
  await db.outboundEmail.create({ data: { to: `sms:${to}`, subject: "SMS", text: redact(text), status: res?.ok ? "sent" : "failed", error: res?.ok ? null : `HTTP ${res?.status ?? "error"}` } });
  if (!res?.ok) throw new Error("We couldn't send the SMS. Please try again in a minute.");
  return true;
}
