import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { CHECKS, type CheckType, type Verdict } from "./bgv";

/**
 * Optional: a short plain-English summary of a finished report written by Claude.
 * Off unless BGV_AI_SUMMARY=1 and ANTHROPIC_API_KEY are set. Only check results go to the model:
 * no name, phone, PAN, Aadhaar or address. Any failure falls back to the rule-based summary.
 */
export async function aiSummary(
  checks: { type: CheckType; result: Verdict | null; summary?: string | null }[],
  flags: string[],
  score: number,
): Promise<string | null> {
  if (process.env.BGV_AI_SUMMARY !== "1" || !process.env.ANTHROPIC_API_KEY) return null;
  const facts = [
    `Risk score: ${score}/100`,
    ...checks.map((c) => `${CHECKS[c.type].label}: ${c.result ?? "pending"} (${c.summary ?? ""})`),
    ...flags.map((f) => `Flag: ${f}`),
  ].join("\n");
  try {
    const client = new Anthropic();
    const res = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 2000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      system:
        "You write the summary line of an employee background-verification report for an HR manager in India. " +
        "Use only the facts given. In 2–3 short sentences, say what is clear and what HR should review and why. " +
        "Don't decide whether to hire; never invent facts. Plain text, no headings or lists.",
      messages: [{ role: "user", content: facts }],
    });
    if (res.stop_reason === "refusal") return null;
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
    return text ? text.slice(0, 600) : null;
  } catch (e) {
    if (e instanceof Anthropic.APIError) console.error(`[ai-summary] API error ${e.status}: ${e.message}`);
    else console.error("[ai-summary]", e);
    return null;
  }
}
