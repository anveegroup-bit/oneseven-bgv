import { test } from "node:test";
import assert from "node:assert/strict";
import { checksFor, cleanRows, compareEmployment, duration, employerKey, overlap, PACKAGES, reportRows, riskLevel, riskScore, summaryText, verdictOf } from "../../src/lib/bgv";
import { parseCsv } from "../../src/lib/csv-parse";

test("packages: Standard is 7 checks, as in the video", () => {
  assert.equal(PACKAGES.STANDARD.checks.length, 7);
  assert.deepEqual(checksFor("INSTANT_ID", true), ["AADHAAR", "PAN", "FACE_MATCH"]);
  assert.ok(checksFor("STANDARD", true).includes("DRIVING_LICENCE"));
  assert.equal(checksFor("COMPREHENSIVE", false).length, 9);
});

test("employer names match despite suffixes", () => {
  assert.equal(employerKey("UrbanCart Stores LLP"), employerKey("Urbancart Stores"));
  assert.equal(employerKey("Brightmart Retail Pvt. Ltd."), employerKey("BRIGHTMART RETAIL PRIVATE LIMITED"));
});

test("Rohan's UAN history: overlap Mar–Jun 2024 flagged as possible dual employment", () => {
  const cv = [
    { employer: "Brightmart Retail Pvt Ltd", fromMonth: "2019-06", toMonth: "2022-02" },
    { employer: "UrbanCart Stores LLP", fromMonth: "2022-03", toMonth: "2024-06" },
    { employer: "QuickServe Foods", fromMonth: "2024-07", toMonth: "2026-11" },
  ];
  const epfo = [
    { employer: "Brightmart Retail Pvt Ltd", fromMonth: "2019-06", toMonth: "2022-02" },
    { employer: "UrbanCart Stores LLP", fromMonth: "2022-03", toMonth: "2024-06" },
    { employer: "QuickServe Foods", fromMonth: "2024-03", toMonth: "2026-11" },
  ];
  const r = compareEmployment(cv, epfo, "2026-12");
  assert.equal(r.result, "REVIEW");
  assert.deepEqual(r.findings.map((f) => f.status), ["MATCH", "MATCH", "OVERLAP"]);
  assert.match(r.flags[0], /from Mar 2024 to Jun 2024/);
  assert.equal(overlap(epfo[0], epfo[1], "2026-12"), null);
});

test("one month of PF overlap at a job change is normal", () => {
  const jobs = [{ employer: "A", fromMonth: "2020-01", toMonth: "2022-03" }, { employer: "B", fromMonth: "2022-03", toMonth: null }];
  assert.equal(compareEmployment(jobs, jobs, "2026-12").result, "CLEAR");
});

test("CV employer missing from EPFO needs review", () => {
  const r = compareEmployment([{ employer: "Star Retail", fromMonth: "2021-01", toMonth: "2024-01" }], [], "2026-12");
  assert.equal(r.result, "REVIEW");
  assert.match(r.flags[0], /No PF record for Star Retail/);
});

test("risk score, level and verdict", () => {
  const rohan = [{ type: "FACE_MATCH" as const, result: "CLEAR" as const, detail: { matchPct: 97 } }, { type: "UAN_EMPLOYMENT" as const, result: "REVIEW" as const }];
  assert.equal(riskScore(rohan), 22);
  assert.equal(riskLevel(22), "Low–medium");
  assert.equal(riskLevel(6), "Low");
  assert.equal(riskLevel(71), "High");
  assert.equal(verdictOf(["CLEAR", "REVIEW"]), "REVIEW");
  assert.equal(verdictOf(["CLEAR", "RED_FLAG", "REVIEW"]), "RED_FLAG");
  assert.equal(verdictOf(["CLEAR", null]), "CLEAR");
});

test("report rows and summary", () => {
  const checks = [
    { type: "AADHAAR" as const, result: "CLEAR" as const }, { type: "PAN" as const, result: "CLEAR" as const }, { type: "FACE_MATCH" as const, result: "CLEAR" as const },
    { type: "COURT" as const, result: "CLEAR" as const }, { type: "UAN_EMPLOYMENT" as const, result: "REVIEW" as const, summary: "Overlap in PF records" },
    { type: "EDUCATION" as const, result: "CLEAR" as const }, { type: "ADDRESS" as const, result: "CLEAR" as const },
  ];
  assert.deepEqual(reportRows(checks).map((r) => [r.label, r.result]), [["Identity & face match", "CLEAR"], ["Court records", "CLEAR"], ["Employment", "REVIEW"], ["Education & address", "CLEAR"]]);
  const s = summaryText(checks, ["Possible dual employment."]);
  assert.match(s, /^Identity, PAN, face match, court, education and address checks are clear\. UAN employment: Overlap in PF records\./);
});

test("durations", () => {
  assert.equal(duration(14_000), "14 seconds");
  assert.equal(duration(18 * 60_000), "18 min");
  assert.equal(duration(28 * 3600_000), "1 day 4 hours");
});

test("bulk rows: mobiles repaired, duplicates merged, bad rows listed", () => {
  const rows = parseCsv("Name,Mobile,Role,Joining date,Email\nRohan Mehta,+91 98200 31457,Store Manager,05/01/2027,rohan@example.com\nSneha Kulkarni,9820031458,Cashier,,\nRohan M,098200-31457,Store Manager,,\nNo Phone,,Cashier,,\nBad,12345,Cashier,,\n,,,,\n");
  const r = cleanRows(rows);
  assert.equal(r.rows, 5);
  assert.equal(r.candidates.length, 2);
  assert.equal(r.candidates[0].phone, "9820031457");
  assert.equal(r.candidates[0].joiningDate?.getMonth(), 0);
  assert.equal(r.fixed, 3); // +91 removed, 0/dash removed, duplicate merged
  assert.deepEqual(r.skipped.map((s) => s.row), [5, 6]);
});
