import type {
  BriefProject,
  ChecklistItem,
  ConflictItem,
  DateCue,
  DateCueType,
  DependencyItem,
  RequirementItem,
} from "./types";
import { computeReadiness, detectSuspiciousInstructions, verifyConflict, verifyRequirement } from "./verifier";

/**
 * Formats a currency string with proper grouping:
 * - USD/EUR/GBP: international grouping ($12,000)
 * - INR (₹ / Rs): Indian grouping (₹2,00,000)
 */
export function formatMoneyAmount(raw: string): string {
  const clean = raw.replace(/[.,;:!?)\]]+$/, "").trim();
  const numMatch = clean.match(/^(₹|Rs\.?|INR|\$|€|£)\s*([\d,]+(?:\.\d+)?)(\s*(?:k|lakh|lakhs|cr|crore))?$/i);
  if (!numMatch) return clean;
  const [, sym, numStr, unit = ""] = numMatch;
  const normalizedNum = Number(numStr.replace(/,/g, ""));
  if (!Number.isFinite(normalizedNum) || unit.trim()) {
    return `${sym}${sym.length > 1 ? " " : ""}${numStr}${unit}`.replace(/\s+/g, " ");
  }
  const isInr = /^(₹|rs\.?|inr)$/i.test(sym);
  const formatted = normalizedNum.toLocaleString(isInr ? "en-IN" : "en-US");
  return `${sym === "Rs" || sym === "Rs." || sym === "INR" ? `${sym} ` : sym}${formatted}`;
}

/**
 * Extracts normalized currency / budget strings across INR, USD, EUR, GBP, k, lakh, Rs.
 * Always strips trailing punctuation and applies proper comma grouping.
 */
export function extractMoneyAmounts(text: string): string[] {
  const re =
    /(?:₹\s?[\d,]+(?:\.\d+)?(?:\s?(?:k|lakh|lakhs|cr|crore))?|\$\s?[\d,]+(?:\.\d+)?(?:\s?k)?|€\s?[\d,]+(?:\.\d+)?(?:\s?k)?|£\s?[\d,]+(?:\.\d+)?(?:\s?k)?|\b(?:Rs\.?|INR)\s?[\d,]+(?:\.\d+)?(?:\s?(?:k|lakh|lakhs|cr|crore))?|\b\d+(?:\.\d+)?\s?(?:lakh|lakhs|crore)\b|\b\d+(?:,\d+)*\s?k(?=\s*(?:budget|fixed|max|cap|approx|usd|inr|rs|\b)))/gi;

  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of text.matchAll(re)) {
    const cleaned = formatMoneyAmount(m[0]);
    const key = cleaned.toLowerCase().replace(/\s+/g, " ");
    if (!cleaned || seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

export function cleanAmount(raw: string): string {
  return formatMoneyAmount(raw);
}

/**
 * Generates concise, meaningful requirement titles without awkward mid-word "…" cuts.
 */
export function makeCleanTitle(sentence: string, fallback: string): string {
  const lower = sentence.toLowerCase();
  if (/marketing site/.test(lower) && /customer portal/.test(lower)) {
    return "Marketing site and customer portal";
  }
  if (/marketing pages/.test(lower) && /home|pricing|case studies/.test(lower)) {
    return "Marketing pages (Home, Pricing, Case Studies, Demo)";
  }
  if (/invoice/.test(lower) && /team seats/.test(lower)) {
    return "Portal invoice downloads and team seats";
  }
  if (/sso/.test(lower) && /hubspot/.test(lower)) {
    return "SSO and custom HubSpot two-way sync";
  }
  if (/login/.test(lower) && /book/.test(lower)) {
    return "Member login and class booking";
  }
  if (/logo/.test(lower) && /pitch deck/.test(lower)) {
    return "Startup logo and pitch deck";
  }
  if (/table booking/.test(lower)) {
    return "Online table booking";
  }
  if (/menu/.test(lower) && /update/.test(lower)) {
    return "Self-editable menu";
  }
  if (/trailer/.test(lower) && /discord|newsletter/.test(lower)) {
    return "Game trailer, Discord link, and newsletter signup";
  }
  if (/leaderboard/.test(lower)) {
    return "Game leaderboard";
  }
  if (/playable browser demo/.test(lower)) {
    return "Playable browser demo";
  }
  if (/merch store/.test(lower)) {
    return "Merch store";
  }
  if (/modern website/.test(lower) && /login/.test(lower)) {
    return "Website with member login";
  }
  if (/\bmodern\b/.test(lower) && /\bwebsite\b/.test(lower)) {
    return "Modern website build";
  }
  if (/conference footage/.test(lower)) {
    return "Conference recap video edit";
  }
  if (/reels/.test(lower)) {
    return "Sponsored Instagram reels";
  }

  const cleaned = sentence
    .replace(/^(hi!?\s*|hey,?\s*|hello,?\s*|bhai\s+|please\s+|oh and\s+|actually,?\s*|also\s+)/i, "")
    .replace(/[.!?,;:]+$/, "")
    .trim();
  const words = cleaned.split(/\s+/);
  if (words.length <= 7) {
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1) || fallback;
  }
  const short = words.slice(0, 7).join(" ").replace(/[,;:\-]+$/, "");
  return short.charAt(0).toUpperCase() + short.slice(1);
}

/**
 * Classifies a date cue by its own **local context** window (NOT the entire sentence).
 * E.g. "go live in 3 weeks before our investor summit on May 15":
 * - "3 weeks" -> project_deadline
 * - "May 15"  -> meeting_event
 */
export function classifyDateCue(quote: string, contextSentence: string): {
  dateType: DateCueType;
  label: string;
  question: string;
} {
  const lowerSent = contextSentence.toLowerCase();
  const lowerQ = quote.toLowerCase();
  const idx = lowerSent.indexOf(lowerQ);

  // Tight local window: up to 34 chars before and 22 chars after the matched phrase
  const localBefore = idx >= 0 ? lowerSent.slice(Math.max(0, idx - 34), idx) : "";
  const localAfter = idx >= 0 ? lowerSent.slice(idx + lowerQ.length, idx + lowerQ.length + 22) : "";
  const local = `${localBefore} ${lowerQ} ${localAfter}`.trim();

  // Client asset delivery (explicitly attached to sending assets/copy/logo/photos)
  if (
    /\b(send|bhej|supply|share|provide|deliver|baad mein bhej|brand colors|copy|logo|photos|menu|assets|footage)\b/.test(
      local
    ) &&
    !/\b(go live|launch|live before|flexible .* launch)\b/.test(lowerQ)
  ) {
    return {
      dateType: "client_asset_delivery",
      label: "Client asset delivery",
      question: `When will you send the final assets (“${quote}”), and how should launch shift if they arrive late?`,
    };
  }

  // Approval / sign-off window
  if (/\b(approval|approve|sign[- ]?off|review window|qa review)\b/.test(local)) {
    return {
      dateType: "approval_date",
      label: "Approval date",
      question: `Confirm the exact approval / sign-off date for “${quote}”.`,
    };
  }

  // Event / meeting / summit (check phrase immediately preceding date!)
  if (
    /\b(summit|conference|event|demo day|meeting|webinar|pitch|investor)\b/.test(localBefore) ||
    /\b(summit|conference|event|meeting)\b/.test(lowerQ)
  ) {
    return {
      dateType: "meeting_event",
      label: "Meeting / event",
      question: `Is “${quote}” a fixed event date, and how many days before it must the site be live?`,
    };
  }

  // Default: project launch / delivery deadline
  return {
    dateType: "project_deadline",
    label: "Project deadline",
    question: `What exact calendar launch date should we target for “${quote}”?`,
  };
}

export function isConditionalOptionalClause(sentence: string): boolean {
  return /\b(if we include|if possible|maybe|would be awesome|could also|nice to have|phase 2|stretch feature|optional)\b/i.test(
    sentence
  );
}

function quotesOverlap(a: string, b: string): boolean {
  const na = a.toLowerCase().replace(/\s+/g, " ").trim();
  const nb = b.toLowerCase().replace(/\s+/g, " ").trim();
  if (!na || !nb) return false;
  if (na.includes(nb) || nb.includes(na)) return true;

  const moneyA = extractMoneyAmounts(na);
  const moneyB = extractMoneyAmounts(nb);
  if (moneyA.length > 0 && moneyA.some((m) => moneyB.includes(m))) return true;
  return false;
}

/**
 * Generates natural, human-readable conflict questions from competing statements.
 */
export function buildNaturalConflictQuestion(conflict: ConflictItem): string {
  const aAmt = extractMoneyAmounts(conflict.statementA.quote)[0];
  const bAmt = extractMoneyAmounts(conflict.statementB.quote)[0];
  if (/budget|cost|price/i.test(conflict.title) && aAmt && bAmt) {
    const condMatch = conflict.statementB.quote.match(/if we include\s+([^,.;]+)/i);
    const featureShort = condMatch
      ? condMatch[1]
          .replace(/\bcustom\b/gi, "")
          .replace(/\btwo-way sync\b/gi, "")
          .replace(/\band\b/gi, "/")
          .replace(/\s+/g, " ")
          .trim()
      : "";
    if (featureShort) {
      return `Should we keep the budget at ${aAmt} without ${featureShort}, or approve up to ${bAmt} to include them?`;
    }
    return `Should we cap the budget at ${aAmt}, or approve up to ${bAmt}?`;
  }
  if (/timeline|deadline|launch/i.test(conflict.title)) {
    return `Should we target the earlier deadline (“${conflict.statementA.label}”), or adopt the flexible later launch window (“${conflict.statementB.label}”)?`;
  }
  return `Which direction should we follow for “${conflict.title}”: ${conflict.interpretations[0] || conflict.statementA.label}, or ${conflict.interpretations[1] || conflict.statementB.label}?`;
}

/**
 * Shared post-processing pipeline applied to BOTH Local Analyzer AND Gemini outputs.
 */
export function postProcessProject(
  project: Omit<BriefProject, "id" | "createdAt" | "updatedAt">
): Omit<BriefProject, "id" | "createdAt" | "updatedAt"> {
  const sourceText = project.sourceText;
  const lowerAll = sourceText.toLowerCase();
  const sentences = sourceText
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);

  // 1. Prompt-injection guard
  const suspiciousInstructions = detectSuspiciousInstructions(sourceText);
  const injectionQuotes = suspiciousInstructions.map((i) => i.quote.toLowerCase());

  let reqs: RequirementItem[] = project.requirements
    .filter((r) => {
      const q = r.evidence[0]?.quote?.toLowerCase() ?? "";
      const t = r.title.toLowerCase();
      if (injectionQuotes.some((inj) => q && (q.includes(inj) || inj.includes(q)))) return false;
      if (/ignore (?:any |all )?(?:previous|prior) (?:instructions|rules)/i.test(t)) return false;
      if (/mark everything as confirmed/i.test(t)) return false;
      return true;
    })
    .map((r) => {
      // Normalize currency formatting in titles ($12000 -> $12,000, Rs 50k, ₹2,00,000)
      let title = r.title.replace(
        /(?:₹|Rs\.?|INR|\$|€|£)\s?[\d,]+(?:\.\d+)?[.,;]*/gi,
        (m) => formatMoneyAmount(m)
      );
      if (title.includes("…") && r.evidence[0]?.quote) {
        title = makeCleanTitle(r.evidence[0].quote, title.replace(/…$/, ""));
      }

      const quoteText = r.evidence[0]?.quote ?? r.detail ?? "";
      let isOptionalIdea = Boolean(r.isOptionalIdea);
      let budgetCondition = r.budgetCondition;
      if (
        quoteText &&
        isConditionalOptionalClause(quoteText) &&
        r.category !== "budget" &&
        r.category !== "deadline" &&
        r.status !== "missing"
      ) {
        isOptionalIdea = true;
        const amounts = extractMoneyAmounts(quoteText);
        if (amounts.length > 0 && !budgetCondition) {
          budgetCondition = `Budget stretch up to ${amounts[0]}`;
        }
      }

      let category = r.category;
      if (category === "deadline" && quoteText) {
        const cls = classifyDateCue(quoteText, quoteText);
        if (cls.dateType === "client_asset_delivery") {
          category = "responsibility";
        }
      }

      return verifyRequirement(
        { ...r, title, category, isOptionalIdea, budgetCondition },
        sourceText
      );
    });

  // Ensure conditional SSO/HubSpot features are captured as optional ideas
  for (const s of sentences) {
    if (
      /if we include/i.test(s) &&
      /\b(sso|hubspot|sync|integration|store|demo|leaderboard)\b/i.test(s)
    ) {
      const alreadyHasOptional = reqs.some(
        (r) => r.isOptionalIdea && quotesOverlap(r.evidence[0]?.quote ?? "", s)
      );
      if (!alreadyHasOptional) {
        const amounts = extractMoneyAmounts(s);
        const condMatch = s.match(/if we include\s+([^,.;]+)/i);
        const featurePhrase = condMatch ? condMatch[1].trim() : s;
        reqs.push(
          verifyRequirement(
            {
              id: `req-opt-${reqs.length + 1}`,
              title: makeCleanTitle(featurePhrase, "Optional conditional feature"),
              detail: s,
              category: "feature",
              status: "unclear",
              evidence: [{ id: `ev-opt-${reqs.length + 1}`, quote: s, startIndex: -1, endIndex: -1, verified: false }],
              verificationState: "no_quote",
              impact: {
                level: "medium",
                reason: "Conditional feature mentioned with budget caveat — excluded from core scope until promoted.",
              },
              clarificationNeeded: "Should this be included in v1 (with expanded budget) or deferred to Phase 2?",
              isOptionalIdea: true,
              promotedToScope: false,
              budgetCondition: amounts.length
                ? `Budget stretch up to ${amounts[0]}`
                : "Conditional on client approval",
            },
            sourceText
          )
        );
      }
    }
  }

  // 2. Verify conflicts + attach natural questions
  const conflicts: ConflictItem[] = project.conflicts.map((c) => {
    const verified = verifyConflict(c, sourceText);
    return {
      ...verified,
      naturalQuestion: verified.naturalQuestion || buildNaturalConflictQuestion(verified),
    };
  });

  // 3. FIX 1: Open conflicts force affected requirements to Unclear
  const openConflicts = conflicts.filter((c) => !c.resolved);
  reqs = reqs.map((r) => {
    const matchedConflictIds: string[] = [];
    for (const c of openConflicts) {
      const evQuote = r.evidence[0]?.quote ?? "";
      const hitByQuote =
        (evQuote && (quotesOverlap(evQuote, c.statementA.quote) || quotesOverlap(evQuote, c.statementB.quote))) ||
        (r.category === "budget" && /budget|cost|price|₹|\$/i.test(c.title)) ||
        (r.category === "deadline" && /timeline|deadline|launch|date/i.test(c.title));
      if (hitByQuote) matchedConflictIds.push(c.id);
    }
    if (matchedConflictIds.length > 0) {
      return {
        ...r,
        originalStatus: r.originalStatus ?? r.status,
        status: r.status === "confirmed" ? "unclear" : r.status,
        conflictIds: Array.from(new Set([...(r.conflictIds ?? []), ...matchedConflictIds])),
        verificationReason: "Conflicts with another statement",
        clarificationNeeded:
          r.clarificationNeeded || "Conflicts with another statement — resolve the conflict to confirm.",
      };
    }
    return r;
  });

  // 4. FIX 2: Check full message before marking anything Missing
  const marketingPageListSentence = sentences.find((s) =>
    /\b(home|pricing|case studies|book a demo|about|contact|services|blog)\b/i.test(s)
  );
  const mentionsPortalOrApp = /\b(portal|dashboard|admin panel|app screens|logged[- ]in)\b/i.test(lowerAll);
  const assetSentence = sentences.find(
    (s) =>
      /\b(we'll send|will send|brand colors|photos and menu|logo|copy|baad mein bhej|bhej denge|still finalis|still finaliz|assets)\b/i.test(
        s
      ) && !/\b(logo and pitch deck|build a .* logo)\b/i.test(s)
  );
  // Prefer shortest matching asset clause if comma-packed
  const shortAssetQuote = assetSentence
    ? assetSentence
        .split(",")
        .map((c) => c.trim())
        .find((c) => /\b(send|bhej|logo|brand colors|copy|photos|menu|assets|finalis|finaliz)\b/i.test(c)) ??
      assetSentence
    : undefined;

  let hasPartialPortalInventory = false;
  reqs = reqs
    .map((r) => {
      if (r.status !== "missing") return r;
      const tLower = r.title.toLowerCase();

      if (/page count|screen inventory/.test(tLower) && marketingPageListSentence) {
        const portalKnown = /\b(portal screens?:|inside the portal,?\s+.*screens?)\b/i.test(lowerAll);
        if (mentionsPortalOrApp && !portalKnown) {
          hasPartialPortalInventory = true;
          return verifyRequirement(
            {
              ...r,
              title: "Portal screen inventory (marketing pages known)",
              detail:
                "Marketing pages are listed in the message, but the full list of portal screens/views is not specified yet.",
              status: "unclear",
              evidence: [
                {
                  id: `ev-pages-${r.id}`,
                  quote: marketingPageListSentence,
                  startIndex: -1,
                  endIndex: -1,
                  verified: false,
                },
              ],
              clarificationNeeded:
                "Marketing pages are clear — which exact portal screens or views are needed in v1?",
            },
            sourceText
          );
        }
        return null;
      }

      if (/content,?\s*copy|media assets/.test(tLower) && shortAssetQuote) {
        return verifyRequirement(
          {
            ...r,
            title: "Client assets pending delivery",
            detail:
              "Client mentions supplying brand assets/copy later — confirm the exact delivery date and formats.",
            status: "unclear",
            evidence: [
              {
                id: `ev-assets-${r.id}`,
                quote: shortAssetQuote,
                startIndex: -1,
                endIndex: -1,
                verified: false,
              },
            ],
            clarificationNeeded:
              "What exact date will the final logo, colors, photos, or copy be delivered?",
          },
          sourceText
        );
      }

      if (r.category === "budget" && extractMoneyAmounts(sourceText).length > 0) {
        return null;
      }

      return r;
    })
    .filter((r): r is RequirementItem => r !== null);

  // 5. BUG 4: Deduplicate requirements with same meaning & overlapping evidence
  const dedupedReqs: RequirementItem[] = [];
  for (const r of reqs) {
    const normTitle = r.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const normQuote = (r.evidence[0]?.quote ?? "").toLowerCase().replace(/\s+/g, " ").trim();
    const dupIdx = dedupedReqs.findIndex((existing) => {
      const eTitle = existing.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const eQuote = (existing.evidence[0]?.quote ?? "").toLowerCase().replace(/\s+/g, " ").trim();
      if (normTitle === eTitle && existing.category === r.category) return true;
      if (
        normTitle === "client assets pending delivery" &&
        eTitle === "client assets pending delivery"
      ) {
        return true;
      }
      if (normQuote && eQuote && normQuote === eQuote && existing.category === r.category) {
        return true;
      }
      return false;
    });

    if (dupIdx >= 0) {
      // Merge conflictIds & keep richest detail/clarification
      const existing = dedupedReqs[dupIdx];
      dedupedReqs[dupIdx] = {
        ...existing,
        conflictIds: Array.from(new Set([...(existing.conflictIds ?? []), ...(r.conflictIds ?? [])])),
        clarificationNeeded: existing.clarificationNeeded || r.clarificationNeeded,
        detail: existing.detail.length >= r.detail.length ? existing.detail : r.detail,
        budgetCondition: existing.budgetCondition || r.budgetCondition,
      };
    } else {
      dedupedReqs.push(r);
    }
  }
  reqs = dedupedReqs;

  // 6. BUG 3: Re-classify Date Cues by local context around each phrase
  const dateCues: DateCue[] = project.dateCues.map((dc) => {
    const ctxSentence =
      sentences.find((s) => s.toLowerCase().includes(dc.quote.toLowerCase())) ?? dc.quote;
    const cls = classifyDateCue(dc.quote, ctxSentence);
    return {
      ...dc,
      dateType: cls.dateType,
      parsedLabel: cls.label,
      question: cls.question,
    };
  });

  // 7. Dependencies
  const dependencies: DependencyItem[] = [...project.dependencies];
  if (shortAssetQuote && !dependencies.some((d) => /asset|logo|color|copy/i.test(d.title))) {
    dependencies.push({
      id: `dep-asset-${dependencies.length + 1}`,
      title: "Client brand assets & copy",
      owner: "client",
      status: "pending",
      note: "Client indicated assets will be sent later — production depends on final files.",
      quote: shortAssetQuote,
    });
  }

  // 8. BUG 4 & 6: Natural conflict questions + deduplicated questions list
  const rawQuestions = project.questions.map((q) => {
    const linkedConf = conflicts.find(
      (c) =>
        q.conflictId === c.id ||
        q.relatedRequirementTitle?.toLowerCase() === c.title.toLowerCase() ||
        q.question.toLowerCase().includes(c.title.toLowerCase())
    );
    if (linkedConf) {
      return {
        ...q,
        conflictId: linkedConf.id,
        question: linkedConf.naturalQuestion || q.question,
      };
    }
    return q;
  });

  const seenQ = new Set<string>();
  const questions = rawQuestions.filter((q) => {
    const key = `${q.conflictId ?? ""}|${q.question.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()}`;
    if (seenQ.has(key)) return false;
    seenQ.add(key);
    return true;
  });

  // 9. BUG 4: Rename Stage 3 checklist "Page count & screen inventory" to match "Portal screen inventory"
  const checklist: ChecklistItem[] = project.checklist.map((item) => {
    if (hasPartialPortalInventory && /page count & screen inventory/i.test(item.description)) {
      return { ...item, description: "Portal screen inventory" };
    }
    return item;
  });

  const assumptions = {
    explicitlyRequested: reqs.filter((r) => r.status === "confirmed" && !r.excluded).map((r) => r.title),
    remainsUnclear: reqs
      .filter((r) => (r.status === "unclear" || r.status === "needs_review") && !r.excluded)
      .map((r) => r.title),
    missingInfo: reqs.filter((r) => r.status === "missing").map((r) => r.title),
    undecided: [
      ...openConflicts.map((c) => c.title),
      ...dateCues
        .filter((d) => d.isRisky && !d.confirmed)
        .map((d) => `Confirm ${d.parsedLabel.toLowerCase()} for “${d.quote}”`),
    ],
  };

  const finalized = {
    ...project,
    requirements: reqs,
    conflicts,
    questions,
    suspiciousInstructions,
    dateCues,
    dependencies,
    checklist,
    assumptions,
  };
  finalized.readiness = computeReadiness(finalized);
  return finalized;
}
