import type { Candidate, Check } from "@prisma/client";
import { CHECKS, PACKAGES, VERDICT_LABEL } from "./bgv";

/** Spreadsheet-safe cell: quotes, and neutralises formulas (=, +, -, @) so Excel won't run them. */
export const csvCell = (v: unknown) => {
  let s = v == null ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const DECISION = { CLEARED: "Cleared", ON_HOLD: "On hold", NOT_CLEARED: "Not cleared" } as const;

export function candidatesCsv(rows: (Candidate & { checks: Check[] })[]) {
  const types = Object.keys(CHECKS) as (keyof typeof CHECKS)[];
  const head = ["Name", "Mobile", "Email", "Role", "Joining date", "Package", "Status", "Risk score", "Result", "Decision", "Completed", ...types.map((t) => CHECKS[t].label)];
  const lines = rows.map((c) => [
    c.name, c.phone, c.email, c.role, c.joiningDate, PACKAGES[c.package].name, c.status.toLowerCase(), c.riskScore, c.verdict ? VERDICT_LABEL[c.verdict] : "", c.decision ? DECISION[c.decision] : "", c.completedAt,
    ...types.map((t) => { const k = c.checks.find((x) => x.type === t); return k ? (k.status === "DONE" ? `${k.result ? VERDICT_LABEL[k.result] : ""}: ${k.summary ?? ""}` : k.status.toLowerCase()) : ""; }),
  ].map(csvCell).join(","));
  return "﻿" + [head.map(csvCell).join(","), ...lines].join("\r\n") + "\r\n";
}
