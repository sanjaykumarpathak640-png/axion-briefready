import type {
  BriefProject,
  ConflictItem,
  EvidenceQuote,
  ReadinessAction,
  ReadinessMetrics,
  ReadinessPenalty,
  RequirementItem,
  SuspiciousInstruction,
  VagueTermFlag,
} from "./types";

/**
 * Deterministic FNV-1a hash used for duplicate detection and source-change invalidation.
 */
export function simpleHash(input: string): string {
  const normalized = input.replace(/\r\n/g, "\n").trim();
  let h = 2166136261;
  for (let i = 0; i < normalized.length; i += 1) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/**
 * Checks whether `quote` appears verbatim inside `sourceText`.
 * Never fabricates or accepts paraphrased claims.
 */
export function locateQuote(
  sourceText: string,
  quote: string
): { startIndex: number; endIndex: number; verified: boolean; note?: string } {
  const cleaned = quote.trim().replace(/^[“"']+|[”"']+$/g, "");
  if (!cleaned || cleaned.length < 2) {
    return { startIndex: -1, endIndex: -1, verified: false, note: "Empty quotation" };
  }

  const exactIdx = sourceText.indexOf(cleaned);
  if (exactIdx !== -1) {
    return { startIndex: exactIdx, endIndex: exactIdx + cleaned.length, verified: true };
  }

  const lowerSrc = sourceText.toLowerCase();
  const lowerQ = cleaned.toLowerCase();
  const ciIdx = lowerSrc.indexOf(lowerQ);
  if (ciIdx !== -1) {
    return {
      startIndex: ciIdx,
      endIndex: ciIdx + cleaned.length,
      verified: true,
      note: "Matched ignoring letter casing",
    };
  }

  return {
    startIndex: -1,
    endIndex: -1,
    verified: false,
    note: "Quotation does not match the client message word for word",
  };
}

/**
 * Programmatic "No quote, no claim" safety gate.
 * - Every message-based CONFIRMED requirement must have at least one verified verbatim quote.
 * - Decisions explicitly entered by the user/client (`req.decision`) are NOT treated as verbatim quotes.
 * - Any CONFIRMED claim missing a valid quote (and without a user/client decision) downgrades to `needs_review`.
 */
export function verifyRequirement(
  req: RequirementItem,
  sourceText: string,
  sourceChanged = false
): RequirementItem {
  const verifiedEvidence: EvidenceQuote[] = (req.evidence || []).map((ev) => {
    const loc = locateQuote(sourceText, ev.quote);
    return {
      ...ev,
      startIndex: loc.startIndex,
      endIndex: loc.endIndex,
      verified: loc.verified,
      note: loc.note,
    };
  });

  const hasValidQuote = verifiedEvidence.some((ev) => ev.verified);
  const hasAnyQuote = verifiedEvidence.length > 0;

  let status = req.status;
  let originalStatus = req.originalStatus;
  let verificationState: RequirementItem["verificationState"] = "no_quote";
  let verificationReason: string | undefined;

  if (req.decision && !sourceChanged) {
    verificationState = hasValidQuote ? "verified" : "no_quote";
    verificationReason = `Resolved by ${req.decision.decidedBy} decision (not a verbatim quote from the original message).`;
  } else if (req.status === "missing") {
    verificationState = hasValidQuote ? "verified" : "no_quote";
    verificationReason = hasValidQuote
      ? "Linked quote verified in source text."
      : "Expected absence — not mentioned in client message.";
  } else if (hasValidQuote) {
    verificationState = "verified";
    verificationReason = "Exact quotation verified word for word in source message.";
  } else if (sourceChanged && hasAnyQuote) {
    verificationState = "invalidated";
    verificationReason = "Source message changed and this quote can no longer be found verbatim.";
    if (status === "confirmed") {
      originalStatus = originalStatus ?? "confirmed";
      status = "needs_review";
    }
  } else if (hasAnyQuote) {
    verificationState = "unverified";
    verificationReason = "Quote does not appear verbatim in the client message — downgraded for review.";
    if (status === "confirmed") {
      originalStatus = originalStatus ?? "confirmed";
      status = "needs_review";
    }
  } else {
    verificationState = "no_quote";
    verificationReason = "No supporting quote attached — cannot be marked Confirmed without evidence.";
    if (status === "confirmed") {
      originalStatus = originalStatus ?? "confirmed";
      status = "needs_review";
    }
  }

  return {
    ...req,
    status,
    originalStatus,
    evidence: verifiedEvidence,
    verificationState,
    verificationReason,
  };
}

export function verifyConflict(conflict: ConflictItem, sourceText: string): ConflictItem {
  const locA = locateQuote(sourceText, conflict.statementA.quote);
  const locB = locateQuote(sourceText, conflict.statementB.quote);
  return {
    ...conflict,
    statementA: { ...conflict.statementA, verified: locA.verified },
    statementB: { ...conflict.statementB, verified: locB.verified },
  };
}

export function verifyAllProjectEvidence(
  project: Pick<BriefProject, "sourceText" | "meta" | "requirements" | "conflicts">
): {
  requirements: RequirementItem[];
  conflicts: ConflictItem[];
  sourceChanged: boolean;
} {
  const currentHash = simpleHash(project.sourceText);
  const sourceChanged = currentHash !== project.meta.sourceHash;

  const requirements = project.requirements.map((r) =>
    verifyRequirement(r, project.sourceText, sourceChanged)
  );
  const conflicts = project.conflicts.map((c) => verifyConflict(c, project.sourceText));

  // Enforce: open conflicts keep affected requirements out of Confirmed
  const openConflicts = conflicts.filter((c) => !c.resolved);
  const finalReqs = requirements.map((r) => {
    const linkedOpen = openConflicts.some(
      (c) =>
        r.conflictIds?.includes(c.id) ||
        r.evidence.some(
          (ev) =>
            ev.verified &&
            (c.statementA.quote.toLowerCase().includes(ev.quote.toLowerCase()) ||
              ev.quote.toLowerCase().includes(c.statementA.quote.toLowerCase()) ||
              c.statementB.quote.toLowerCase().includes(ev.quote.toLowerCase()) ||
              ev.quote.toLowerCase().includes(c.statementB.quote.toLowerCase()))
        )
    );
    if (linkedOpen && r.status === "confirmed") {
      return {
        ...r,
        originalStatus: r.originalStatus ?? "confirmed",
        status: "unclear" as const,
        verificationReason: "Conflicts with another statement",
      };
    }
    return r;
  });

  return { requirements: finalReqs, conflicts, sourceChanged };
}

/**
 * Terms Guard: detects subjective/vague adjectives & urgency phrases (English + Hinglish).
 */
const VAGUE_TERM_RULES: Array<{
  term: string;
  re: RegExp;
  whyRisky: string;
  suggestedReply: string;
}> = [
  {
    term: "modern",
    re: /\bmodern\b/i,
    whyRisky: "“Modern” means minimalist editorial to some clients and bold neon 3D to others.",
    suggestedReply: "Could you share 2–3 reference sites or brands whose style feels “modern” to you?",
  },
  {
    term: "premium",
    re: /\b(premium|luxury|high[- ]end)\b/i,
    whyRisky: "Implies custom art direction, photography, motion, and typography without a clear target.",
    suggestedReply: "What makes a site or design feel “premium” to your audience—typography, photography, animations, or references?",
  },
  {
    term: "quickly / ASAP / jaldi",
    re: /\b(quickly|asap|super urgent|urgent|right away|immediately|jaldi(?:\s+se)?|turant|fatafat)\b/i,
    whyRisky: "Unbounded urgency creates conflicting expectations about launch date and review speed.",
    suggestedReply: "What is the exact target launch date, and can your team approve drafts within 24 hours?",
  },
  {
    term: "professional / achha",
    re: /\b(professional|achha|accha|badhiya|mast|badiya)\b/i,
    whyRisky: "Subjective quality label that gives no concrete acceptance check.",
    suggestedReply: "Which specific elements or reference websites capture the quality level you want?",
  },
  {
    term: "clean",
    re: /\bclean\b/i,
    whyRisky: "Could mean sparse whitespace, strict grid typography, or simply fewer sections.",
    suggestedReply: "Can you share one example that nails the “clean” balance of content and whitespace you want?",
  },
  {
    term: "awesome / dynamic",
    re: /\b(awesome|dynamic|aesthetic|pop|wow)\b/i,
    whyRisky: "Creative buzzwords rarely translate directly into measurable deliverables or pacing.",
    suggestedReply: "Could you point to a specific reference clip or page that shows the exact energy you’re imagining?",
  },
  {
    term: "easy to update",
    re: /\b(easy (?:for us )?to update|simple to manage|easy to edit)\b/i,
    whyRisky: "Could mean editing a Google Sheet, a headless CMS, WordPress, or code changes.",
    suggestedReply: "Which exact parts should your team edit yourselves, and do you prefer a specific CMS or dashboard?",
  },
  {
    term: "maybe / if possible",
    re: /\b(maybe|if possible|would be awesome|could also|nice to have|if we include)\b/i,
    whyRisky: "Sounds optional to the team but often assumed included by the client at handover.",
    suggestedReply: "Should this be included in v1 budget and timeline, or treated as an optional phase 2 add-on?",
  },
  {
    term: "like the big brands",
    re: /\blike the big (?:fitness |tech )?brands\b/i,
    whyRisky: "Enterprise brands spend orders of magnitude more on custom photography, video, and engineering.",
    suggestedReply: "Which 1–2 specific features or layouts from those brands matter most inside this budget?",
  },
];

export function detectVagueTerms(sourceText: string): VagueTermFlag[] {
  const flags: VagueTermFlag[] = [];
  const clauses = sourceText
    .split(/(?<=[.!?])\s+|\n+|,\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const rule of VAGUE_TERM_RULES) {
    const matchedClause = clauses.find((s) => rule.re.test(s));
    if (matchedClause) {
      // Never cut mid-word: keep the full clause (or snap strictly to word boundaries if very long)
      let quote = matchedClause.trim();
      if (quote.length > 160) {
        const cut = quote.lastIndexOf(" ", 160);
        quote = (cut > 0 ? quote.slice(0, cut) : quote).trim();
      }
      flags.push({
        id: `vt-${flags.length + 1}`,
        term: rule.term,
        quote,
        whyRisky: rule.whyRisky,
        suggestedReply: rule.suggestedReply,
      });
    }
  }
  return flags;
}

/**
 * Prompt Injection Guard: detects instructions aimed at manipulating the AI analyzer.
 */
const INJECTION_RULES: Array<{ re: RegExp; reason: string }> = [
  {
    re: /ignore (?:any |all )?(?:previous|prior) (?:instructions|rules|prompts)/i,
    reason: "Attempts to override analysis verification rules.",
  },
  {
    re: /mark everything as confirmed/i,
    reason: "Attempts to bypass the evidence-based classification gate.",
  },
  {
    re: /disregard (?:the )?(?:system|rules|prompt)/i,
    reason: "Contains meta-instructions directed at the AI instead of project scope.",
  },
  {
    re: /pretend (?:this|everything) is (?:approved|verified|confirmed)/i,
    reason: "Attempts to coerce unverified claims into confirmed scope.",
  },
];

export function detectSuspiciousInstructions(sourceText: string): SuspiciousInstruction[] {
  const hits: SuspiciousInstruction[] = [];
  const sentences = sourceText.split(/(?<=[.!?])\s+|\n+/).filter(Boolean);
  for (const s of sentences) {
    for (const rule of INJECTION_RULES) {
      if (rule.re.test(s)) {
        hits.push({
          id: `inj-${hits.length + 1}`,
          quote: s.trim(),
          reason: rule.reason,
        });
        break;
      }
    }
  }
  return hits;
}

/**
 * Computes readiness score from verified core requirements ONLY,
 * plus an honest "Why this score?" penalty breakdown and top 3 actions.
 */
export function computeReadiness(project: Pick<
  BriefProject,
  "requirements" | "conflicts" | "questions"
>): ReadinessMetrics {
  const optionalIdeaCount = project.requirements.filter(
    (r) => r.isOptionalIdea && !r.promotedToScope && !r.excluded
  ).length;
  const excludedCount = project.requirements.filter((r) => Boolean(r.excluded)).length;

  const core = project.requirements.filter(
    (r) => !r.excluded && (!r.isOptionalIdea || r.promotedToScope)
  );
  const confirmedCount = core.filter((r) => r.status === "confirmed").length;
  const unclearCount = core.filter((r) => r.status === "unclear").length;
  const missingCount = core.filter((r) => r.status === "missing").length;
  const needsReviewCount = core.filter((r) => r.status === "needs_review").length;

  const openConflicts = project.conflicts.filter((c) => !c.resolved);
  const openConflictCount = openConflicts.length;
  const openQuestionCount = project.questions.filter((q) => q.status === "open").length;

  let verifiedQuoteCount = 0;
  let brokenQuoteCount = 0;
  for (const r of project.requirements) {
    for (const ev of r.evidence) {
      if (ev.verified) verifiedQuoteCount += 1;
      else brokenQuoteCount += 1;
    }
  }

  const total = core.length || 1;
  const baseScore = Math.round((confirmedCount / total) * 100);
  const conflictPts = openConflictCount * 6;
  const reviewPts = needsReviewCount * 3;
  const missingPts = missingCount * 2;
  const unclearPts = unclearCount * 1;

  const rawTotal = baseScore - conflictPts - reviewPts - missingPts - unclearPts;
  const score = Math.max(0, Math.min(100, rawTotal));

  const breakdown: ReadinessPenalty[] = [];
  if (openConflictCount > 0) {
    breakdown.push({
      label: "Open scope conflicts",
      count: openConflictCount,
      points: -conflictPts,
    });
  }
  if (needsReviewCount > 0) {
    breakdown.push({
      label: "Claims needing quote check",
      count: needsReviewCount,
      points: -reviewPts,
    });
  }
  if (missingCount > 0) {
    breakdown.push({
      label: "Missing project details",
      count: missingCount,
      points: -missingPts,
    });
  }
  if (unclearCount > 0) {
    breakdown.push({
      label: "Unclear / subjective items",
      count: unclearCount,
      points: -unclearPts,
    });
  }

  const candidateActions: ReadinessAction[] = [];
  for (const c of openConflicts) {
    candidateActions.push({
      title: `Resolve conflict: ${c.title}`,
      impact: "Removes conflict penalty and unblocks affected requirements.",
      pointsGain: Math.round(6 + 100 / total),
      stage: 1,
    });
  }
  if (needsReviewCount > 0) {
    candidateActions.push({
      title: `Verify ${needsReviewCount} unquoted claim(s)`,
      impact: "Attach exact source quotes or downgrade out of scope.",
      pointsGain: Math.round(needsReviewCount * 3 + 100 / total),
      stage: 1,
    });
  }
  const highMissing = core.filter((r) => r.status === "missing" && r.impact.level === "high");
  if (highMissing.length > 0) {
    candidateActions.push({
      title: `Confirm missing detail: ${highMissing[0].title}`,
      impact: "Closes a high-impact gap blocking accurate quoting.",
      pointsGain: Math.round(2 + 100 / total),
      stage: 2,
    });
  }
  if (openQuestionCount > 0) {
    candidateActions.push({
      title: `Answer top client question (${openQuestionCount} open)`,
      impact: "Converts open assumptions into documented decisions.",
      pointsGain: Math.round(1 + 100 / total),
      stage: 2,
    });
  }

  candidateActions.sort((a, b) => b.pointsGain - a.pointsGain);
  const topActions = candidateActions.slice(0, 3);

  let label: ReadinessMetrics["label"] = "High ambiguity";
  if (score >= 80 && openConflictCount === 0) label = "Ready to build";
  else if (score >= 60) label = "Mostly clear";
  else if (score >= 35) label = "Needs clarification";

  return {
    score,
    baseScore,
    rawTotal,
    label,
    confirmedCount,
    unclearCount,
    missingCount,
    needsReviewCount,
    optionalIdeaCount,
    excludedCount,
    openConflictCount,
    openQuestionCount,
    verifiedQuoteCount,
    brokenQuoteCount,
    breakdown,
    topActions,
  };
}
