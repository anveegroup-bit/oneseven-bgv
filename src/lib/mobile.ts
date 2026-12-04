/** Small shared helpers: Indian mobile numbers, WhatsApp/SMS share links, masking and demo mode. Pure functions. */

const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // no 0/O, 1/I

/** Short random code like "7Q2X9". `rand` is injectable for tests. */
export function shortCode(rand: () => number = Math.random, len = 5): string {
  let s = "";
  for (let i = 0; i < len; i++) s += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)];
  return s;
}

/** Indian mobile to 10 digits, or null. Accepts +91, 0 prefix, spaces and dashes. */
export function normalizeMobile(input: string | null | undefined): string | null {
  if (!input) return null;
  let d = input.replace(/[^\d]/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

/** "+91 98901 22334" */
export const formatMobile = (m: string) => `+91 ${m.slice(0, 5)} ${m.slice(5)}`;

/** WhatsApp click-to-chat link with a prefilled message. Opens the user's own WhatsApp. */
export const whatsappLink = (mobile: string | null, text: string) =>
  `https://wa.me/${mobile ? "91" + mobile : ""}?text=${encodeURIComponent(text)}`;

/** sms: link with a prefilled body (works on Android and iOS). */
export const smsLink = (mobile: string | null, text: string) => `sms:${mobile ? "+91" + mobile : ""}?&body=${encodeURIComponent(text)}`;

/** "····7890" */
export const maskAccount = (acc: string | null | undefined) => (acc ? `····${acc.replace(/\s/g, "").slice(-4)}` : "");

/** Demo site only: simulated bank transfers, filings and messages. Never for a real business. */
export const demoMode = () => process.env.DEMO_MODE === "1";
