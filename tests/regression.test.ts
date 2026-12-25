import assert from "node:assert/strict";
import test from "node:test";
import { applyClientAnswerToProject, applyPastedClientReply, previewPastedClientReply } from "../src/lib/answer-resolution";
import { buildBriefSections, buildDeveloperPrompt } from "../src/lib/brief-builder";
import { resolveConflictOnProject } from "../src/lib/conflict-resolution";
import { runLocalAnalysis } from "../src/lib/local-analyzer";
import { classifyDateCue, extractMoneyAmounts, formatMoneyAmount } from "../src/lib/post-process";
import { RICH_CONVERSATION_SAMPLE } from "../src/lib/samples";
import { buildBriefShareHash, parseBriefShareHash } from "../src/lib/share-links";
import type { BriefProject } from "../src/lib/types";

function makeProject(text: string): BriefProject {
  const now = new Date().toISOString();
  return {
    ...runLocalAnalysis(text, "web_dev"),
    id: "reg-1",
    createdAt: now,
    updatedAt: now,
  };
}

test("REG 1A: Choosing strict $12,000 cap excludes SSO/HubSpot from confirmed scope and dev prompt", () => {
  const initial = makeProject(RICH_CONVERSATION_SAMPLE.text);
  const budgetConf = initial.conflicts.find((c) => /budget/i.test(c.title));
  assert.ok(budgetConf, "Expected budget conflict");

  const resolved = resolveConflictOnProject(initial, budgetConf.id, {
    resolved: true,
    resolutionType: "option_a",
    resolutionDecision: budgetConf.interpretations[0],
    decidedBy: "client",
  });

  const sso = resolved.requirements.find((r) => /sso|hubspot/i.test(r.title + " " + r.detail));
  assert.ok(sso, "Expected SSO/HubSpot optional requirement");
  assert.notEqual(sso.status, "confirmed", "SSO/HubSpot MUST NOT be Confirmed on $12,000 strict cap");
  assert.equal(sso.excluded, true, "SSO/HubSpot must be marked excluded/deferred");

  const budgetReq = resolved.requirements.find(
    (r) => r.category === "budget" && /\$12,000/.test(r.title) && !/conditional/i.test(r.title)
  );
  assert.ok(budgetReq, "Expected $12,000 budget requirement");
  assert.equal(budgetReq.status, "confirmed");
  assert.ok(budgetReq.decision, "Budget must be stored as a decision, not verbatim quote");

  const brief = buildBriefSections(resolved);
  const devPrompt = buildDeveloperPrompt(resolved);
  assert.ok(!brief.confirmedScope.includes("SSO and custom HubSpot"), "SSO/HubSpot must not be in Confirmed scope");
  assert.ok(!devPrompt.includes("SSO and custom HubSpot\n"), "SSO/HubSpot must not be in Confirmed dev prompt");
  assert.ok(brief.pendingDecisions.includes("EXCLUDED / DEFERRED"), "Excluded item must appear under Pending/Excluded");

  const linkedQ = resolved.questions.find((q) => q.conflictId === budgetConf.id);
  assert.equal(linkedQ?.status, "resolved");
});

test("REG 1B: Choosing $15,000 stretch option approves budget AND promotes SSO/HubSpot into scope", () => {
  const initial = makeProject(RICH_CONVERSATION_SAMPLE.text);
  const budgetConf = initial.conflicts.find((c) => /budget/i.test(c.title));
  assert.ok(budgetConf);

  const resolved = resolveConflictOnProject(initial, budgetConf.id, {
    resolved: true,
    resolutionType: "option_b",
    resolutionDecision: budgetConf.interpretations[1],
    decidedBy: "client",
  });

  const sso = resolved.requirements.find((r) => /sso|hubspot/i.test(r.title + " " + r.detail));
  assert.ok(sso);
  assert.equal(sso.promotedToScope, true);
  assert.equal(sso.excluded, false);
});

test("REG 1C: Custom typed budget decision updates budget ONLY and leaves optional idea Unclear", () => {
  const initial = makeProject(RICH_CONVERSATION_SAMPLE.text);
  const budgetConf = initial.conflicts.find((c) => /budget/i.test(c.title));
  assert.ok(budgetConf);

  const resolved = resolveConflictOnProject(initial, budgetConf.id, {
    resolved: true,
    resolutionType: "custom",
    resolutionDecision: "Approved budget is $13,500",
    decidedBy: "user",
  });

  const sso = resolved.requirements.find((r) => /sso|hubspot/i.test(r.title + " " + r.detail));
  assert.ok(sso);
  assert.equal(sso.status, "unclear");
  assert.equal(Boolean(sso.promotedToScope), false);
  assert.equal(Boolean(sso.excluded), false);
});

test("REG 3: Date types classified by local phrase context, not full sentence", () => {
  const s =
    "Timeline is super urgent — we have to go live in 3 weeks before our investor summit on May 15. Later aiming for a flexible June launch.";
  assert.equal(classifyDateCue("super urgent", s).dateType, "project_deadline");
  assert.equal(classifyDateCue("3 weeks", s).dateType, "project_deadline");
  assert.equal(classifyDateCue("May 15", s).dateType, "meeting_event");
  assert.equal(classifyDateCue("flexible June launch", s).dateType, "project_deadline");

  const assetSent = "We'll send brand colors and copy next week.";
  assert.equal(classifyDateCue("next week", assetSent).dateType, "client_asset_delivery");
});

test("REG 4: Duplicate 'Client assets pending delivery' merged and Stage 3 matches Portal screen inventory", () => {
  const proj = makeProject(RICH_CONVERSATION_SAMPLE.text);
  const assets = proj.requirements.filter((r) => /client assets pending delivery/i.test(r.title));
  assert.equal(assets.length, 1, `Expected 1 deduplicated asset req, got ${assets.length}`);

  const genericPageChk = proj.checklist.find((c) => /page count & screen inventory/i.test(c.description));
  assert.equal(genericPageChk, undefined, "Stage 3 checklist should not keep generic 'Page count & screen inventory'");
});

test("REG 5: Hinglish brief extracts website deliverable, flags modern & jaldi Unclear with short quotes", () => {
  const msg = "Bhai ek modern website chahiye jaldi se, budget 2 lakh hai, logo baad mein bhej denge.";
  const proj = makeProject(msg);

  const web = proj.requirements.find((r) => r.category === "deliverable" && /website/i.test(r.title));
  assert.ok(web, "Expected website deliverable");
  assert.equal(web.status, "unclear");
  assert.ok(web.evidence[0].quote.length < msg.length, "Quote should be shorter than entire message");

  const modernVague = proj.vagueTerms.find((v) => /modern/i.test(v.term));
  assert.ok(modernVague && modernVague.quote.length < msg.length);

  const budget = proj.requirements.find((r) => r.category === "budget");
  assert.ok(budget && budget.status === "confirmed");
  assert.ok(budget.evidence[0].quote.length < msg.length);
});

test("REG 6: Score math adds up, currency formatting groups properly, natural conflict question", () => {
  const proj = makeProject(RICH_CONVERSATION_SAMPLE.text);
  const r = proj.readiness;
  const penaltySum = (r.breakdown ?? []).reduce((sum, p) => sum + p.points, 0);
  assert.equal(r.rawTotal, (r.baseScore ?? 0) + penaltySum);
  assert.equal(r.score, Math.max(0, Math.min(100, r.rawTotal ?? 0)));

  assert.equal(formatMoneyAmount("$12000"), "$12,000");
  assert.equal(formatMoneyAmount("₹200000"), "₹2,00,000");
  assert.ok(extractMoneyAmounts("budget $15,000,").includes("$15,000"));

  const budgetConf = proj.conflicts.find((c) => /budget/i.test(c.title));
  assert.ok(budgetConf?.naturalQuestion?.includes("Should we keep the budget at $12,000"));
});

test("CLIENT ANSWER 1A: Clear pasted hosting reply updates requirement, score, brief, dev prompt & share link", () => {
  const initial = makeProject(RICH_CONVERSATION_SAMPLE.text);
  const hostingReqBefore = initial.requirements.find((r) => /hosting/i.test(r.title));
  assert.ok(hostingReqBefore);
  assert.equal(hostingReqBefore.status, "missing");

  const replied = applyPastedClientReply(
    initial,
    "We will own and pay for the domain and hosting on Vercel."
  );
  assert.equal(replied.resolvedCount, 1);

  const after = replied.project;
  const hostingReqAfter = after.requirements.find((r) => r.id === hostingReqBefore.id);
  assert.ok(hostingReqAfter);
  assert.equal(hostingReqAfter.status, "confirmed");
  assert.equal(hostingReqAfter.verificationReason, "Client answer - not a quote from the original message");
  assert.equal(hostingReqAfter.decision?.text, "We will own and pay for the domain and hosting on Vercel.");

  assert.ok(after.readiness.confirmedCount > initial.readiness.confirmedCount);
  assert.ok((after.readiness.baseScore ?? 0) > (initial.readiness.baseScore ?? 0));

  const brief = buildBriefSections(after);
  assert.ok(!brief.pendingDecisions.includes("MISSING: Hosting, domain & deployment ownership"));
  assert.ok(brief.confirmedScope.includes("Client answer - not a quote from the original message"));

  const devPrompt = buildDeveloperPrompt(after);
  assert.ok(devPrompt.includes("Hosting, domain & deployment ownership"));

  const shareParsed = parseBriefShareHash(buildBriefShareHash(after));
  assert.ok(shareParsed?.sections.confirmedScope.includes("Vercel"));
});

test("CLIENT ANSWER 1B: Vague/partial/empty answers do NOT confirm; reopen restores previous state", () => {
  const initial = makeProject(RICH_CONVERSATION_SAMPLE.text);
  const hostingQ = initial.questions.find((q) => /hosting/i.test(q.question));
  assert.ok(hostingQ);

  // Empty resolve blocked
  const emptyRes = applyClientAnswerToProject(initial, hostingQ.id, "   ", "apply");
  assert.equal(emptyRes.outcome, "blocked_empty");
  assert.equal(emptyRes.project.questions.find((q) => q.id === hostingQ.id)?.status, "open");

  // Vague Hinglish answer keeps open & Unclear
  const vagueRes = applyClientAnswerToProject(initial, hostingQ.id, "baad mein batayenge", "apply");
  assert.equal(vagueRes.outcome, "kept_open_vague");
  assert.equal(vagueRes.project.questions.find((q) => q.id === hostingQ.id)?.status, "open");
  assert.equal(
    vagueRes.project.requirements.find((r) => /hosting/i.test(r.title))?.status,
    "unclear"
  );

  // Partial hosting answer (owner only, missing provider) stays Unclear & open
  const partialRes = applyClientAnswerToProject(
    initial,
    hostingQ.id,
    "We will own and pay for it ourselves.",
    "apply"
  );
  assert.equal(partialRes.outcome, "kept_open_partial");
  assert.equal(partialRes.project.questions.find((q) => q.id === hostingQ.id)?.status, "open");
  assert.equal(
    partialRes.project.requirements.find((r) => /hosting/i.test(r.title))?.status,
    "unclear"
  );

  // Clear answer -> Confirmed, then Reopen -> restored to missing
  const clearRes = applyClientAnswerToProject(
    initial,
    hostingQ.id,
    "We will own and pay for the domain and hosting on Vercel.",
    "apply"
  );
  assert.equal(clearRes.outcome, "resolved");
  const reopened = applyClientAnswerToProject(clearRes.project, hostingQ.id, "", "reopen");
  assert.equal(reopened.outcome, "reopened");
  assert.equal(reopened.project.questions.find((q) => q.id === hostingQ.id)?.status, "open");
  assert.equal(
    reopened.project.requirements.find((r) => /hosting/i.test(r.title))?.status,
    "missing"
  );
});

test("CLIENT ANSWER 1C: Manual briefEdits are NOT overwritten when applying client answers", () => {
  const initial = makeProject(RICH_CONVERSATION_SAMPLE.text);
  const edited: BriefProject = {
    ...initial,
    briefEdits: { overview: "Custom manually edited overview" },
  };
  const hostingQ = edited.questions.find((q) => /hosting/i.test(q.question));
  assert.ok(hostingQ);
  const applied = applyClientAnswerToProject(
    edited,
    hostingQ.id,
    "We will own and pay for the domain and hosting on Vercel.",
    "apply"
  );
  assert.equal(applied.project.briefEdits.overview, "Custom manually edited overview");
});

test("EXCLUDED 2: When SSO/HubSpot is Excluded/Deferred, its clarification question is closed & prompt cleared", () => {
  const initial = makeProject(RICH_CONVERSATION_SAMPLE.text);
  const budgetConf = initial.conflicts.find((c) => /budget/i.test(c.title));
  assert.ok(budgetConf);

  const resolved = resolveConflictOnProject(initial, budgetConf.id, {
    resolved: true,
    resolutionType: "option_a",
    resolutionDecision: budgetConf.interpretations[0],
    decidedBy: "client",
  });

  const sso = resolved.requirements.find((r) => /sso|hubspot/i.test(r.title + " " + r.detail));
  assert.ok(sso);
  assert.equal(sso.excluded, true);
  assert.equal(sso.clarificationNeeded, undefined, "Excluded item must clear v1/phase2 clarification prompt");

  const ssoQ = resolved.questions.find(
    (q) =>
      q.relatedRequirementId === sso.id ||
      q.relatedRequirementTitle?.toLowerCase() === sso.title.toLowerCase()
  );
  if (ssoQ) {
    assert.equal(ssoQ.status, "resolved", "Linked question for excluded item must be closed");
  }
});

test("CLIENT ANSWER 1D: Pasted Q1:/A: block matches by question text, NOT index position", () => {
  const initial = makeProject(RICH_CONVERSATION_SAMPLE.text);
  // In "Conflicts & email", Q1 is a conflict — hosting is further down the list!
  assert.ok(initial.questions[0].conflictId, "Sanity: first open question is a conflict");

  const replied = applyPastedClientReply(
    initial,
    "Q1: Who will own and pay for the domain, hosting, and production environment?\nA: We will own and pay for the domain and hosting on Vercel."
  );
  assert.equal(replied.resolvedCount, 1);

  const after = replied.project;
  // Conflict MUST stay open (not hijacked by Q1 index!)
  assert.equal(after.conflicts[0].resolved, false, "Budget conflict must NOT be resolved by hosting Q1 text");
  // Hosting requirement MUST be confirmed with exact client answer!
  const hostingReq = after.requirements.find((r) => /hosting/i.test(r.title));
  assert.ok(hostingReq);
  assert.equal(hostingReq.status, "confirmed");
  assert.equal(hostingReq.detail, "Confirmed by client answer");
  assert.equal(hostingReq.decision?.text, "We will own and pay for the domain and hosting on Vercel.");

  // Preview must NOT mutate original project
  const preview = previewPastedClientReply(
    initial,
    "Q1: Who will own and pay for the domain, hosting, and production environment?\nA: We will own and pay for the domain and hosting on Vercel."
  );
  assert.equal(preview.items.length, 1);
  assert.equal(preview.items[0].nextStatus, "confirmed");
  assert.equal(initial.requirements.find((r) => /hosting/i.test(r.title))?.status, "missing");

  // Reopen restores previous missing description
  const hostingQ = after.questions.find((q) => /hosting/i.test(q.question));
  assert.ok(hostingQ);
  const reopened = applyClientAnswerToProject(after, hostingQ.id, "", "reopen");
  const hostingRestored = reopened.project.requirements.find((r) => /hosting/i.test(r.title));
  assert.equal(hostingRestored?.status, "missing");
  assert.ok(hostingRestored?.detail.includes("The request does not state"));
});
