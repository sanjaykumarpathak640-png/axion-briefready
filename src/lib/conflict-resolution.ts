import type { BriefProject } from "./types";
import { computeReadiness } from "./verifier";

export interface ConflictResolutionPayload {
  resolved: boolean;
  resolutionType?: "option_a" | "option_b" | "custom";
  resolutionDecision?: string;
  decidedBy?: "user" | "client";
}

/**
 * Resolves (or reopens) a conflict with explicit per-requirement effects.
 * - Option A on budget conflict: budget Confirmed; linked optional/stretch features Excluded/Deferred (outside scope!).
 * - Option B on budget conflict: budget Confirmed up to stretch cap; linked optional/stretch features promoted into scope!
 * - Custom typed decision: updates ONLY the primary budget/timeline requirement; linked optional ideas stay Unclear!
 * - Decisions are ALWAYS stored on `req.decision` (never as verbatim source quotes).
 */
export function resolveConflictOnProject(
  project: BriefProject,
  conflictId: string,
  payload: ConflictResolutionPayload
): BriefProject {
  const now = new Date().toISOString();
  const target = project.conflicts.find((c) => c.id === conflictId);
  if (!target) return project;

  const isBudgetConflict = /budget|cost|price|₹|\$|rs\.?|lakh/i.test(target.title);
  const isTimelineConflict = /timeline|deadline|launch|date/i.test(target.title);
  const decidedBy = payload.decidedBy ?? "client";

  const conflicts = project.conflicts.map((c) =>
    c.id === conflictId
      ? {
          ...c,
          resolved: payload.resolved,
          resolutionType: payload.resolved ? payload.resolutionType : undefined,
          resolutionDecision: payload.resolved ? payload.resolutionDecision : undefined,
          decidedBy: payload.resolved ? decidedBy : undefined,
          resolvedAt: payload.resolved ? now : undefined,
        }
      : c
  );

  // Build updated set of remaining open conflicts
  const openConflictIds = new Set(conflicts.filter((c) => !c.resolved).map((c) => c.id));

  const excludedReqIds = new Set<string>();
  const excludedReqTitles = new Set<string>();

  const requirements = project.requirements.map((r) => {
    const linkedHere = Boolean(r.conflictIds?.includes(conflictId));
    const isLinkedOptional =
      Boolean(r.isOptionalIdea) &&
      (linkedHere ||
        (isBudgetConflict &&
          Boolean(r.budgetCondition) &&
          target.statementB.quote.toLowerCase().includes((r.evidence[0]?.quote ?? "").toLowerCase().slice(0, 24))));

    if (!linkedHere && !isLinkedOptional) return r;

    if (!payload.resolved) {
      return {
        ...r,
        status: "unclear" as const,
        excluded: false,
        promotedToScope: isLinkedOptional ? false : r.promotedToScope,
        decision: undefined,
        clarificationNeeded: isLinkedOptional
          ? "Should this be included in v1 or moved to a separate phase?"
          : r.clarificationNeeded,
        verificationReason: "Conflicts with another statement",
      };
    }

    const otherOpen = (r.conflictIds ?? []).some(
      (cid) => cid !== conflictId && openConflictIds.has(cid)
    );

    const decisionText = payload.resolutionDecision ?? "";

    // Handling optional/stretch features linked to a budget conflict
    if (isBudgetConflict && r.isOptionalIdea) {
      if (payload.resolutionType === "option_a") {
        // Strict lower cap -> Exclude/Defer stretch features strictly outside confirmed scope!
        excludedReqIds.add(r.id);
        excludedReqTitles.add(r.title.toLowerCase());
        return {
          ...r,
          status: "unclear" as const,
          excluded: true,
          promotedToScope: false,
          clarificationNeeded: undefined, // Bug 2: remove "Should this be included in v1..." when excluded
          decision: {
            text: `Excluded / Deferred (${decisionText})`,
            decidedBy,
            decidedAt: now,
            conflictId,
          },
          verificationReason: `Excluded by ${decidedBy} decision (not part of confirmed scope).`,
        };
      }
      if (payload.resolutionType === "option_b") {
        // Stretch budget chosen -> Move into confirmed scope!
        return {
          ...r,
          status: otherOpen ? ("unclear" as const) : ("confirmed" as const),
          excluded: false,
          promotedToScope: true,
          decision: {
            text: `Approved in scope (${decisionText})`,
            decidedBy,
            decidedAt: now,
            conflictId,
          },
          verificationReason: `Approved by ${decidedBy} decision (not a verbatim quote from the original message).`,
        };
      }
      // Custom typed decision -> Leave optional idea Unclear unless user explicitly promotes it!
      return {
        ...r,
        status: "unclear" as const,
        excluded: false,
        promotedToScope: false,
        verificationReason: "Budget decision recorded — confirm separately whether this optional idea is included.",
      };
    }

    // Handling primary budget or timeline requirements
    if (
      (isBudgetConflict && r.category === "budget") ||
      (isTimelineConflict && r.category === "deadline") ||
      linkedHere
    ) {
      // Custom typed budget decision updates ONLY the primary budget line (not conditional alternate stretch row)
      if (
        payload.resolutionType === "custom" &&
        isBudgetConflict &&
        r.category === "budget" &&
        /conditional|stretch/i.test(r.title)
      ) {
        return {
          ...r,
          status: "unclear" as const,
          decision: undefined,
          verificationReason: "Alternate stretch mention superseded by typed budget decision — kept out of Confirmed.",
        };
      }

      if (payload.resolutionType === "option_a" && isBudgetConflict && /conditional|stretch/i.test(r.title)) {
        return {
          ...r,
          status: "unclear" as const,
          excluded: true,
          decision: {
            text: `Not approved (${decisionText})`,
            decidedBy,
            decidedAt: now,
            conflictId,
          },
          verificationReason: `Excluded by ${decidedBy} decision.`,
        };
      }

      if (payload.resolutionType === "option_b" && isTimelineConflict && /urgent|hard/i.test(r.title)) {
        return {
          ...r,
          status: "unclear" as const,
          excluded: true,
          decision: {
            text: `Superseded (${decisionText})`,
            decidedBy,
            decidedAt: now,
            conflictId,
          },
          verificationReason: `Superseded by ${decidedBy} decision.`,
        };
      }

      if (payload.resolutionType === "option_a" && isTimelineConflict && /flexible|later/i.test(r.title)) {
        return {
          ...r,
          status: "unclear" as const,
          excluded: true,
          decision: {
            text: `Superseded (${decisionText})`,
            decidedBy,
            decidedAt: now,
            conflictId,
          },
          verificationReason: `Superseded by ${decidedBy} decision.`,
        };
      }

      return {
        ...r,
        status: otherOpen ? ("unclear" as const) : ("confirmed" as const),
        excluded: false,
        decision: {
          text: decisionText,
          decidedBy,
          decidedAt: now,
          conflictId,
        },
        verificationReason: otherOpen
          ? "Conflicts with another statement"
          : `Resolved by ${decidedBy} decision (not a verbatim quote from the original message).`,
      };
    }

    return r;
  });

  // Sync linked clarification question + close questions linked to excluded/deferred items
  const questions = project.questions.map((q) => {
    const linkedToConflict =
      q.conflictId === conflictId ||
      q.relatedRequirementTitle?.toLowerCase() === target.title.toLowerCase();
    const linkedToExcluded =
      (q.relatedRequirementId && excludedReqIds.has(q.relatedRequirementId)) ||
      (q.relatedRequirementTitle && excludedReqTitles.has(q.relatedRequirementTitle.toLowerCase()));

    if (linkedToConflict) {
      return {
        ...q,
        status: payload.resolved ? ("resolved" as const) : ("open" as const),
        answer: payload.resolved ? payload.resolutionDecision ?? q.answer : "",
        answeredAt: payload.resolved ? now : undefined,
      };
    }
    if (payload.resolved && linkedToExcluded) {
      return {
        ...q,
        status: "resolved" as const,
        answer: `Excluded / Deferred by ${decidedBy} decision (${payload.resolutionDecision ?? ""})`,
        answeredAt: now,
      };
    }
    // Reopening conflict also reopens questions that were auto-closed for excluded items
    if (!payload.resolved && q.answer.startsWith("Excluded / Deferred by")) {
      const stillMatchesOptional = project.requirements.some(
        (r) =>
          r.isOptionalIdea &&
          (r.id === q.relatedRequirementId ||
            r.title.toLowerCase() === (q.relatedRequirementTitle ?? "").toLowerCase())
      );
      if (stillMatchesOptional) {
        return {
          ...q,
          status: "open" as const,
          answer: "",
          answeredAt: undefined,
        };
      }
    }
    return q;
  });

  // Sync assumptions
  const updated: BriefProject = {
    ...project,
    conflicts,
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
      undecided: conflicts.filter((c) => !c.resolved).map((c) => c.title),
    },
    updatedAt: now,
  };
  updated.readiness = computeReadiness(updated);
  return updated;
}
