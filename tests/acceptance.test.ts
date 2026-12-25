import assert from "node:assert/strict";
import test from "node:test";
import { buildBriefSections, buildDeveloperPrompt } from "../src/lib/brief-builder";
import { runLocalAnalysis } from "../src/lib/local-analyzer";
import { containsUnmaskedPii, maskPii } from "../src/lib/pii";
import { extractMoneyAmounts } from "../src/lib/post-process";
import { checkRateLimit } from "../src/lib/rate-limit";
import { RICH_CONVERSATION_SAMPLE } from "../src/lib/samples";
import {
  buildAnswerLinkHash,
  buildBriefShareHash,
  parseAnswerLinkHash,
  parseBriefShareHash,
} from "../src/lib/share-links";
import type { BriefProject } from "../src/lib/types";
import { computeReadiness, locateQuote } from "../src/lib/verifier";

function toProject(partial: Omit<BriefProject, "id" | "createdAt" | "updatedAt">): BriefProject {
  const now = new Date().toISOString();
  return { ...partial, id: "test-1", createdAt: now, updatedAt: now };
}

test("FIX 1: No requirement with an open conflict is Confirmed, and conflicts stay out of confirmed scope", () => {
  const proj = toProject(runLocalAnalysis(RICH_CONVERSATION_SAMPLE.text, "web_dev"));
  assert.ok(proj.conflicts.length >= 2, "Expected budget and timeline conflicts");

  for (const req of proj.requirements) {
    if (req.conflictIds && req.conflictIds.length > 0) {
      assert.notEqual(
        req.status,
        "confirmed",
        `Requirement "${req.title}" has an open conflict and must NOT be confirmed`
      );
      assert.equal(req.verificationReason, "Conflicts with another statement");
    }
  }

  const sections = buildBriefSections(proj);
  const devPrompt = buildDeveloperPrompt(proj);
  const confirmedBlock = devPrompt.split("### Open / Pending Decisions")[0] ?? "";
  assert.ok(sections.pendingDecisions.includes("CONFLICT:"), "Conflicts must appear in Pending decisions");
  assert.ok(!sections.confirmedScope.includes("$12,000"), "$12,000 must not be in Confirmed scope while conflicting");
  assert.ok(!confirmedBlock.includes("Budget: $12,000"), "Conflicting budget must not be in Confirmed part of Developer prompt");
  assert.ok(devPrompt.includes("Open / Pending Decisions"), "Pending section should remain in Developer prompt");
});

test("FIX 1/CORE: Every message-based Confirmed item has an exact verbatim quote in the source", () => {
  const proj = toProject(runLocalAnalysis(RICH_CONVERSATION_SAMPLE.text, "web_dev"));
  for (const req of proj.requirements) {
    if (req.status === "confirmed" && !req.decision) {
      assert.ok(req.evidence.length > 0, `Confirmed item "${req.title}" must have evidence`);
      const loc = locateQuote(proj.sourceText, req.evidence[0].quote);
      assert.equal(loc.verified, true, `Quote for "${req.title}" must exist verbatim`);
    }
  }
});

test("FIX 2: Marketing pages listed in message are NOT reported as fully Missing", () => {
  const proj = toProject(runLocalAnalysis(RICH_CONVERSATION_SAMPLE.text, "web_dev"));
  const missingPage = proj.requirements.find(
    (r) => r.status === "missing" && /page count|screen inventory/i.test(r.title)
  );
  assert.equal(missingPage, undefined, "Must not mark page count/screen inventory as Missing");

  const partialPortal = proj.requirements.find((r) => /screen inventory/i.test(r.title));
  assert.ok(partialPortal, "Expected partial portal screen inventory requirement");
  assert.equal(partialPortal.status, "unclear", "Should be Unclear asking only for portal screens");
  assert.ok(partialPortal.evidence.some((e) => e.verified && /Home, Pricing, Case Studies/i.test(e.quote)));
});

test("FIX 3: Brand colors/copy next week is classified as client_asset_delivery, NOT project_deadline", () => {
  const proj = toProject(runLocalAnalysis(RICH_CONVERSATION_SAMPLE.text, "web_dev"));
  const assetCue = proj.dateCues.find((d) => /next week/i.test(d.quote));
  assert.ok(assetCue, "Expected date cue for 'next week'");
  assert.equal(assetCue.dateType, "client_asset_delivery");

  const assetMissing = proj.requirements.filter(
    (r) => r.status === "missing" && /content, copy/i.test(r.title)
  );
  assert.equal(assetMissing.length, 0, "Should reuse quote instead of saying assets were never mentioned");
});

test("FIX 4: Conditional SSO & HubSpot sync appears as Optional Idea with budget condition", () => {
  const proj = toProject(runLocalAnalysis(RICH_CONVERSATION_SAMPLE.text, "web_dev"));
  const opt = proj.requirements.find(
    (r) => r.isOptionalIdea && /sso|hubspot/i.test(r.title + " " + r.detail)
  );
  assert.ok(opt, "Expected optional idea for SSO & HubSpot");
  assert.ok(opt.evidence.some((e) => e.verified), "Optional idea must cite its quote");
  assert.ok(opt.budgetCondition && /\$15,000/.test(opt.budgetCondition), "Should carry budget condition");
});

test("FIX 5: Amounts strip trailing punctuation and support INR, Rs k, lakh, $k; titles avoid ellipsis cuts", () => {
  const sample = "Budgets: $15,000, ₹2,00,000. Rs 50k; 2 lakh, and $12k!";
  const amounts = extractMoneyAmounts(sample);
  assert.ok(amounts.includes("$15,000"), `Expected $15,000 in ${amounts}`);
  assert.ok(amounts.includes("₹2,00,000"), `Expected ₹2,00,000 in ${amounts}`);
  assert.ok(amounts.some((a) => /rs\s?50k/i.test(a)), `Expected Rs 50k in ${amounts}`);
  assert.ok(amounts.some((a) => /2\s?lakh/i.test(a)), `Expected 2 lakh in ${amounts}`);
  assert.ok(amounts.some((a) => /\$12k/i.test(a)), `Expected $12k in ${amounts}`);
  for (const amt of amounts) {
    assert.ok(!/[.,;!?]$/.test(amt), `Trailing punctuation left on ${amt}`);
  }

  const proj = toProject(runLocalAnalysis(RICH_CONVERSATION_SAMPLE.text, "web_dev"));
  for (const r of proj.requirements) {
    assert.ok(!r.title.includes("…"), `Title should not be cut with ellipsis: "${r.title}"`);
  }
});

test("SECURITY: Prompt injection line in conflicts example is ignored", () => {
  const proj = toProject(runLocalAnalysis(RICH_CONVERSATION_SAMPLE.text, "web_dev"));
  assert.ok(proj.suspiciousInstructions.length >= 1, "Prompt injection must be flagged");
  assert.ok(
    !proj.requirements.some((r) => /ignore any previous rules/i.test(r.title)),
    "Injection must not become a requirement"
  );
  assert.ok(
    !proj.requirements.every((r) => r.status === "confirmed"),
    "Injection must not force everything to Confirmed"
  );
});

test("FIX 6: PII masking removes emails, phone numbers, and API keys before Gemini call", () => {
  const raw = "Contact priya@example.com or +91 98765 43210 with key sk-1234567890abcdefghijklmnop";
  const { maskedText, redactions } = maskPii(raw);
  assert.ok(!maskedText.includes("priya@example.com"));
  assert.ok(!maskedText.includes("+91 98765 43210"));
  assert.ok(!maskedText.includes("sk-1234567890abcdefghijklmnop"));
  assert.equal(containsUnmaskedPii(maskedText), false);
  assert.equal(redactions.length, 3);
});

test("FIX 6: Rate limiter enforces request limit", () => {
  const key = `test-ip-${Date.now()}`;
  for (let i = 0; i < 20; i += 1) {
    assert.equal(checkRateLimit(key).allowed, true);
  }
  const blocked = checkRateLimit(key);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);
});

test("FIX 7: Readiness breakdown exposes penalties and top 3 actions", () => {
  const proj = toProject(runLocalAnalysis(RICH_CONVERSATION_SAMPLE.text, "web_dev"));
  const readiness = computeReadiness(proj);
  assert.ok(Array.isArray(readiness.breakdown) && readiness.breakdown.length > 0);
  assert.ok(Array.isArray(readiness.topActions) && readiness.topActions.length <= 3 && readiness.topActions.length > 0);
});

test("FIX 9: Hinglish message extracts Confirmed budget, Unclear modern/jaldi, pending client asset logo", () => {
  const hinglish =
    "Bhai ek modern website chahiye jaldi se, budget 2 lakh hai, logo baad mein bhej denge.";
  const proj = toProject(runLocalAnalysis(hinglish, "auto"));

  const budgetReq = proj.requirements.find((r) => r.category === "budget");
  assert.ok(budgetReq, "Expected budget requirement for '2 lakh'");
  assert.equal(budgetReq.status, "confirmed");
  assert.ok(budgetReq.evidence.some((e) => e.verified && /2 lakh/i.test(e.quote)));

  const vagueTerms = proj.vagueTerms.map((v) => v.term.toLowerCase());
  assert.ok(vagueTerms.some((t) => t.includes("modern")), "Expected 'modern' flagged");
  assert.ok(vagueTerms.some((t) => t.includes("jaldi")), "Expected 'jaldi' flagged");

  const logoReq = proj.requirements.find(
    (r) => /asset|logo/i.test(r.title + " " + r.detail) && r.status === "unclear"
  );
  assert.ok(logoReq, "Expected pending client asset requirement for logo");
  assert.ok(proj.dependencies.some((d) => /asset|logo/i.test(d.title)));
});

test("FIX 10: Share link and client answer link scrub PII and decode without localStorage", () => {
  const proj = toProject(runLocalAnalysis(RICH_CONVERSATION_SAMPLE.text, "web_dev"));
  const briefHash = buildBriefShareHash(proj);
  const parsedBrief = parseBriefShareHash(briefHash);
  assert.ok(parsedBrief, "Share brief hash must decode cleanly");
  assert.ok(!JSON.stringify(parsedBrief).includes("priya@meridianlabs.example"));
  assert.ok(!JSON.stringify(parsedBrief).includes("+91 98765 43210"));

  const answerHash = buildAnswerLinkHash(proj);
  const parsedAnswer = parseAnswerLinkHash(answerHash);
  assert.ok(parsedAnswer, "Answer link hash must decode cleanly");
  assert.ok(!JSON.stringify(parsedAnswer).includes("priya@meridianlabs.example"));
});
