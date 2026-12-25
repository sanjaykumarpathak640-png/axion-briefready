import { resolveConflictOnProject } from "./conflict-resolution";
import type { BriefProject, ClarificationQuestion, RequirementItem } from "./types";
import { computeReadiness } from "./verifier";

export interface AnswerEvaluation {
  quality: "empty" | "vague" | "partial" | "clear";
  feedback: string;
  missingPartPrompt?: string;
}

const VAGUE_ANSWER_RE =
  /^\s*(?:not sure|unsure|maybe|perhaps|soon|later|tbd|tba|idk|i don'?t know|don'?t know|will check|let'?s see|depends|we'?ll see|ok|okay|yes|no|sure|baad mein(?:\s+batayenge|\s+bataenge|\s+dekhenge)?|dekhte hain|pata nahi|abhi nahi|soch ke batayenge)[.!?\s]*$/i;

/**
 * Classifies whether a client answer is empty, vague, partial, or clear/complete.
 * Uses general heuristics covering hosting, budget, deadline, revisions, assets, and pages.
 */
export function evaluateClientAnswer(
  question: Pick<ClarificationQuestion, "question" | "relatedRequirementTitle">,
  rawAnswer: string
): AnswerEvaluation {
  const ans = rawAnswer.trim();
  if (!ans) {
    return {
      quality: "empty",
      feedback: "Enter a clear client answer before resolving this question.",
    };
  }

  if (ans.length < 6 || VAGUE_ANSWER_RE.test(ans)) {
    return {
      quality: "vague",
      feedback: "Answer is too vague — keeping the requirement Unclear and the question open.",
      missingPartPrompt: "Please share a concrete decision (specific owner, date, number, or scope).",
    };
  }

  // Reject vague phrasing embedded inside a slightly longer non-committal reply
  if (
    /\b(not sure yet|will let you know|baad mein batayenge|still deciding|need to check with|tbd)\b/i.test(
      ans
    ) &&
    ans.length < 65
  ) {
    return {
      quality: "vague",
      feedback: "Client has not decided yet — keeping the requirement Unclear and the question open.",
      missingPartPrompt: "Please confirm the final decision once internal review is complete.",
    };
  }

  const qLower = `${question.question} ${question.relatedRequirementTitle ?? ""}`.toLowerCase();
  const aLower = ans.toLowerCase();

  // Partial check: Hosting / domain ownership & provider
  if (/\b(host(?:ing)?|domain)\b/.test(qLower)) {
    const hasOwner = /\b(we will|we'll|client|our team|you will|agency|i will|my team|own|pay|manage)\b/.test(
      aLower
    );
    const hasProvider = /\b(vercel|netlify|aws|gcp|azure|cloudflare|godaddy|namecheap|hostinger|digitalocean|render|railway|heroku|cpanel|wordpress|shopify|webflow|supabase)\b/.test(
      aLower
    );
    if (hasOwner && !hasProvider) {
      return {
        quality: "partial",
        feedback: "Ownership is clear, but the hosting/domain provider is still missing.",
        missingPartPrompt: "Which hosting/domain provider will you use (e.g., Vercel, AWS, Cloudflare)?",
      };
    }
    if (hasProvider && !hasOwner) {
      return {
        quality: "partial",
        feedback: "Provider is clear, but ownership/billing responsibility is still missing.",
        missingPartPrompt: "Who will own and pay for the domain and hosting account?",
      };
    }
  }

  // Partial check: Revisions & turnaround
  if (/\brevision/.test(qLower) && /\bturnaround/.test(qLower)) {
    const hasCount = /\b\d+|unlimited|one|two|three|four|five\b/.test(aLower);
    const hasTime = /\b(hour|hours|hr|hrs|day|days|week|weeks|business day)\b/.test(aLower);
    if (hasCount && !hasTime) {
      return {
        quality: "partial",
        feedback: "Revision count is clear, but review turnaround time is still missing.",
        missingPartPrompt: "What is your target turnaround time for reviewing each draft?",
      };
    }
    if (hasTime && !hasCount) {
      return {
        quality: "partial",
        feedback: "Turnaround time is clear, but included revision count is still missing.",
        missingPartPrompt: "How many revision rounds should be included?",
      };
    }
  }

  // Partial check: Assets / handoff date
  if (/\b(copy|logo|photos|assets|brand colors)\b/.test(qLower) && /\bwhen|date\b/.test(qLower)) {
    const hasSpecificDate =
      /\b(\d{1,2}\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}|monday|tuesday|wednesday|thursday|friday|tomorrow|today|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2})\b/i.test(
        aLower
      );
    const hasReady = /\b(ready today|already ready|attached|sent|done)\b/.test(aLower);
    if (!hasSpecificDate && !hasReady) {
      return {
        quality: "partial",
        feedback: "Assets mentioned, but no exact delivery date was confirmed.",
        missingPartPrompt: "What exact calendar date will the final assets be delivered?",
      };
    }
  }

  return {
    quality: "clear",
    feedback: "Clear client answer recorded — linked requirement updated.",
  };
}

function findLinkedRequirement(
  project: BriefProject,
  q: ClarificationQuestion
): RequirementItem | undefined {
  if (q.relatedRequirementId) {
    const byId = project.requirements.find((r) => r.id === q.relatedRequirementId);
    if (byId) return byId;
  }
  if (q.relatedRequirementTitle) {
    const target = q.relatedRequirementTitle.toLowerCase().trim();
    const byTitle = project.requirements.find((r) => r.title.toLowerCase().trim() === target);
    if (byTitle) return byTitle;
  }
  return undefined;
}

export interface ApplyAnswerResult {
  project: BriefProject;
  outcome: "resolved" | "reopened" | "kept_open_vague" | "kept_open_partial" | "blocked_empty";
  message: string;
}

/**
 * Single shared entry point used by:
 * - Pasted client replies (Stage 2)
 * - Inline typed answers (Stage 2)
 * - Resolve / Reopen button (Stage 2)
 * Never confirms a requirement on an empty, vague, or partial answer.
 * Never overwrites manual `briefEdits`.
 */
export function applyClientAnswerToProject(
  project: BriefProject,
  questionId: string,
  rawAnswer: string,
  action: "apply" | "reopen" = "apply"
): ApplyAnswerResult {
  const q = project.questions.find((item) => item.id === questionId);
  if (!q) {
    return { project, outcome: "blocked_empty", message: "Question not found." };
  }

  // Reopen path
  if (action === "reopen") {
    if (q.conflictId) {
      const reopened = resolveConflictOnProject(project, q.conflictId, { resolved: false });
      return {
        project: reopened,
        outcome: "reopened",
        message: "Conflict question reopened — linked requirement moved back to Unclear.",
      };
    }

    const now = new Date().toISOString();
    const linked = findLinkedRequirement(project, q);
    const requirements = project.requirements.map((r) => {
      if (!linked || r.id !== linked.id) return r;
      const restoredStatus = r.previousStatus ?? r.originalStatus ?? "missing";
      return {
        ...r,
        status: restoredStatus,
        detail: r.previousDetail ?? r.detail,
        previousStatus: undefined,
        previousDetail: undefined,
        decision: undefined,
        verificationReason:
          restoredStatus === "missing"
            ? "Expected absence — not mentioned in client message."
            : "Reopened for further clarification.",
        clarificationNeeded: r.previousClarificationNeeded ?? q.question,
        previousClarificationNeeded: undefined,
      };
    });

    const questions = project.questions.map((item) =>
      item.id === q.id
        ? {
            ...item,
            status: "open" as const,
            answerQuality: undefined,
            answerFeedback: undefined,
            answeredAt: undefined,
          }
        : item
    );

    const updated: BriefProject = {
      ...project,
      requirements,
      questions,
      assumptions: {
        explicitlyRequested: requirements
          .filter((r) => r.status === "confirmed" && !r.excluded)
          .map((r) => r.title),
        remainsUnclear: requirements
          .filter((r) => (r.status === "unclear" || r.status === "needs_review") && !r.excluded)
          .map((r) => r.title),
        missingInfo: requirements.filter((r) => r.status === "missing").map((r) => r.title),
        undecided: project.conflicts.filter((c) => !c.resolved).map((c) => c.title),
      },
      updatedAt: now,
    };
    updated.readiness = computeReadiness(updated);
    return {
      project: updated,
      outcome: "reopened",
      message: "Question reopened and linked requirement restored to its previous state.",
    };
  }

  // Evaluate answer before making ANY status change
  const cleanAnswer = rawAnswer.trim();
  const evaluation = evaluateClientAnswer(q, cleanAnswer);

  if (evaluation.quality === "empty") {
    return {
      project,
      outcome: "blocked_empty",
      message: evaluation.feedback,
    };
  }

  const now = new Date().toISOString();

  // Vague or Partial answer -> MUST stay open & Unclear (never Confirmed!)
  if (evaluation.quality === "vague" || evaluation.quality === "partial") {
    const linked = findLinkedRequirement(project, q);
    const requirements = project.requirements.map((r) => {
      if (!linked || r.id !== linked.id) return r;
      return {
        ...r,
        previousStatus: r.previousStatus ?? r.status,
        status: "unclear" as const,
        decision: undefined,
        verificationReason: evaluation.feedback,
        clarificationNeeded: evaluation.missingPartPrompt ?? q.question,
      };
    });

    const questions = project.questions.map((item) =>
      item.id === q.id
        ? {
            ...item,
            status: "open" as const,
            answer: cleanAnswer,
            answerQuality: evaluation.quality,
            answerFeedback: evaluation.feedback,
          }
        : item
    );

    const updated: BriefProject = {
      ...project,
      requirements,
      questions,
      assumptions: {
        explicitlyRequested: requirements
          .filter((r) => r.status === "confirmed" && !r.excluded)
          .map((r) => r.title),
        remainsUnclear: requirements
          .filter((r) => (r.status === "unclear" || r.status === "needs_review") && !r.excluded)
          .map((r) => r.title),
        missingInfo: requirements.filter((r) => r.status === "missing").map((r) => r.title),
        undecided: project.conflicts.filter((c) => !c.resolved).map((c) => c.title),
      },
      updatedAt: now,
    };
    updated.readiness = computeReadiness(updated);
    return {
      project: updated,
      outcome: evaluation.quality === "vague" ? "kept_open_vague" : "kept_open_partial",
      message: evaluation.feedback,
    };
  }

  // Clear, complete answer to a CONFLICT question -> delegate to resolveConflictOnProject!
  if (q.conflictId) {
    const conf = project.conflicts.find((c) => c.id === q.conflictId);
    let resolutionType: "option_a" | "option_b" | "custom" = "custom";
    const ansLower = cleanAnswer.toLowerCase();
    if (conf) {
      const optA = (conf.interpretations[0] ?? "").toLowerCase();
      const optB = (conf.interpretations[1] ?? "").toLowerCase();
      const aTokens = optA.match(/\$[\d,]+|₹[\d,]+|strict|exclude|mvp|earlier/g) ?? [];
      const bTokens = optB.match(/\$[\d,]+|₹[\d,]+|stretch|include|flexible|later/g) ?? [];
      const hitA = aTokens.filter((t) => ansLower.includes(t)).length;
      const hitB = bTokens.filter((t) => ansLower.includes(t)).length;
      if (hitA > hitB && hitA > 0) resolutionType = "option_a";
      else if (hitB > hitA && hitB > 0) resolutionType = "option_b";
    }
    const resolved = resolveConflictOnProject(project, q.conflictId, {
      resolved: true,
      resolutionType,
      resolutionDecision: cleanAnswer,
      decidedBy: "client",
    });
    const questions = resolved.questions.map((item) =>
      item.id === q.id
        ? {
            ...item,
            answerQuality: "clear" as const,
            answerFeedback: evaluation.feedback,
          }
        : item
    );
    return {
      project: { ...resolved, questions },
      outcome: "resolved",
      message: "Conflict resolved from client answer — scope, brief, and score updated.",
    };
  }

  // Clear, complete answer to a normal requirement question
  const linked = findLinkedRequirement(project, q);
  const requirements = project.requirements.map((r) => {
    if (!linked || r.id !== linked.id) return r;
    return {
      ...r,
      previousStatus: r.previousStatus ?? r.status,
      previousDetail: r.previousDetail ?? r.detail,
      previousClarificationNeeded: r.previousClarificationNeeded ?? r.clarificationNeeded,
      status: "confirmed" as const,
      detail: "Confirmed by client answer",
      decision: {
        text: cleanAnswer,
        decidedBy: "client" as const,
        decidedAt: now,
      },
      verificationReason: "Client answer - not a quote from the original message",
      clarificationNeeded: undefined,
    };
  });

  const questions = project.questions.map((item) =>
    item.id === q.id
      ? {
          ...item,
          status: "resolved" as const,
          answer: cleanAnswer,
          answerQuality: "clear" as const,
          answerFeedback: evaluation.feedback,
          answeredAt: now,
        }
      : item
  );

  // Note: Never overwrite `project.briefEdits` automatically!
  const updated: BriefProject = {
    ...project,
    requirements,
    questions,
    assumptions: {
      explicitlyRequested: requirements
        .filter((r) => r.status === "confirmed" && !r.excluded)
        .map((r) => r.title),
      remainsUnclear: requirements
        .filter((r) => (r.status === "unclear" || r.status === "needs_review") && !r.excluded)
        .map((r) => r.title),
      missingInfo: requirements.filter((r) => r.status === "missing").map((r) => r.title),
      undecided: project.conflicts.filter((c) => !c.resolved).map((c) => c.title),
    },
    updatedAt: now,
  };
  updated.readiness = computeReadiness(updated);

  return {
    project: updated,
    outcome: "resolved",
    message: "Client answer applied — linked requirement, score, brief, and exports updated.",
  };
}

export interface ReplyPreviewItem {
  questionId: string;
  questionText: string;
  answer: string;
  outcome: ApplyAnswerResult["outcome"];
  requirementTitle: string;
  previousStatus: string;
  nextStatus: string;
  feedback: string;
}

export interface ReplyPreviewResult {
  nextProject: BriefProject;
  items: ReplyPreviewItem[];
  resolvedCount: number;
  keptOpenCount: number;
  unmatchedCount: number;
}

/**
 * Pure read-only preview of a pasted client reply using the exact same matching logic
 * as `applyPastedClientReply`. Does NOT mutate `project`.
 */
export function previewPastedClientReply(
  project: BriefProject,
  replyText: string
): ReplyPreviewResult {
  const raw = replyText.trim();
  if (!raw) {
    return { nextProject: project, items: [], resolvedCount: 0, keptOpenCount: 0, unmatchedCount: 0 };
  }

  let current = project;
  const items: ReplyPreviewItem[] = [];
  let resolvedCount = 0;
  let keptOpenCount = 0;
  let unmatchedCount = 0;

  const openSnapshot = project.questions.filter((q) => q.status === "open");

  const stopWords = new Set([
    "the", "and", "for", "will", "with", "are", "that", "this", "what", "who", "when", "how",
    "your", "our", "you", "can", "from", "into", "about", "should", "need", "needs", "have",
  ]);
  const tokenize = (s: string) =>
    new Set(
      (s.toLowerCase().match(/[a-z0-9$₹]+/g) ?? []).filter(
        (w) => w.length >= 3 && !stopWords.has(w)
      )
    );
  const normText = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

  const recordMatch = (targetQ: ClarificationQuestion, ans: string) => {
    const linkedBefore = findLinkedRequirement(current, targetQ);
    const res = applyClientAnswerToProject(current, targetQ.id, ans, "apply");
    current = res.project;
    const linkedAfter = linkedBefore
      ? current.requirements.find((r) => r.id === linkedBefore.id)
      : undefined;

    if (res.outcome === "resolved") resolvedCount += 1;
    else if (res.outcome === "kept_open_vague" || res.outcome === "kept_open_partial") keptOpenCount += 1;

    items.push({
      questionId: targetQ.id,
      questionText: targetQ.question,
      answer: ans,
      outcome: res.outcome,
      requirementTitle:
        linkedBefore?.title ||
        targetQ.relatedRequirementTitle ||
        (targetQ.conflictId ? "Linked conflict" : "General question"),
      previousStatus: linkedBefore?.status ?? targetQ.status,
      nextStatus: linkedAfter?.status ?? (res.outcome === "resolved" ? "confirmed" : "unclear"),
      feedback: res.message,
    });
  };

  // 1. Structured Q1: <question text> \n A: <answer> blocks (DO NOT alter matching logic)
  const qaMatches = [...raw.matchAll(/Q(\d+):\s*([^\n]+)\nA:\s*([^\n]+(?:\n(?!Q\d+:)[^\n]+)*)/gi)];
  if (qaMatches.length > 0) {
    for (const m of qaMatches) {
      const idx = Number(m[1]) - 1;
      const pastedQuestion = m[2].trim();
      const ans = m[3].trim();
      if (!ans || /^\(still to confirm\)$/i.test(ans)) continue;

      const openNow = current.questions.filter((q) => q.status === "open");
      const normPasted = normText(pastedQuestion);

      let targetQ = openNow.find((q) => normText(q.question) === normPasted);
      if (!targetQ) {
        const pqTokens = tokenize(pastedQuestion);
        let bestScore = 0;
        for (const q of openNow) {
          const qTokens = tokenize(`${q.question} ${q.relatedRequirementTitle ?? ""}`);
          let overlap = 0;
          for (const tok of pqTokens) {
            if (qTokens.has(tok)) overlap += 1;
          }
          if (overlap > bestScore) {
            bestScore = overlap;
            targetQ = q;
          }
        }
        if (bestScore < 2) targetQ = undefined;
      }
      if (!targetQ) targetQ = openSnapshot[idx];
      if (!targetQ) {
        unmatchedCount += 1;
        continue;
      }
      recordMatch(targetQ, ans);
    }
    return { nextProject: current, items, resolvedCount, keptOpenCount, unmatchedCount };
  }

  // 2. Plain reply lines matched by keyword overlap
  const lines = raw
    .split(/\n+/)
    .map((l) => l.replace(/^\d+[.)]\s*/, "").trim())
    .filter((l) => l.length >= 4);

  for (const line of lines) {
    const aTokens = tokenize(line);
    let bestQ: ClarificationQuestion | null = null;
    let bestScore = 0;
    for (const q of current.questions.filter((x) => x.status === "open")) {
      const qTokens = tokenize(`${q.question} ${q.relatedRequirementTitle ?? ""}`);
      let overlap = 0;
      for (const tok of aTokens) {
        if (qTokens.has(tok)) overlap += 1;
      }
      if (overlap > bestScore) {
        bestScore = overlap;
        bestQ = q;
      }
    }
    if (bestQ && bestScore >= 1) recordMatch(bestQ, line);
    else unmatchedCount += 1;
  }

  return { nextProject: current, items, resolvedCount, keptOpenCount, unmatchedCount };
}

/**
 * Matches pasted client reply text and applies immediately via `previewPastedClientReply`.
 */
export function applyPastedClientReply(
  project: BriefProject,
  replyText: string
): {
  project: BriefProject;
  resolvedCount: number;
  keptOpenCount: number;
  unmatchedCount: number;
} {
  const preview = previewPastedClientReply(project, replyText);
  return {
    project: preview.nextProject,
    resolvedCount: preview.resolvedCount,
    keptOpenCount: preview.keptOpenCount,
    unmatchedCount: preview.unmatchedCount,
  };
}
