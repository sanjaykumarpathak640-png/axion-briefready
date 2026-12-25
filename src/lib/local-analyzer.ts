import { detectLensFromText, getLensById } from "./lenses";
import { maskPii } from "./pii";
import {
  classifyDateCue,
  extractMoneyAmounts,
  isConditionalOptionalClause,
  makeCleanTitle,
  postProcessProject,
} from "./post-process";
import type {
  BriefProject,
  ChecklistItem,
  ClarificationQuestion,
  ConflictItem,
  DateCue,
  DependencyItem,
  LensId,
  RequirementCategory,
  RequirementItem,
} from "./types";
import {
  detectSuspiciousInstructions,
  detectVagueTerms,
  simpleHash,
  verifyConflict,
  verifyRequirement,
} from "./verifier";

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);
}

function guessProjectName(text: string, fallbackLabel: string): string {
  const subj = text.match(/^Subject:\s*(.+)$/im);
  if (subj?.[1]) return subj[1].trim().slice(0, 60);

  const lower = text.toLowerCase();
  if (lower.includes("yoga studio")) return "Yoga Studio Website";
  if (lower.includes("indie game")) return "Indie Game Launch Site";
  if (lower.includes("restaurant")) return "Restaurant Website Redesign";
  if (lower.includes("skincare")) return "Skincare Launch Reels";
  if (lower.includes("conference footage")) return "Conference Recap Video";
  if (lower.includes("pitch deck")) return "Startup Logo & Pitch Deck";
  if (lower.includes("customer portal")) return "SaaS Marketing & Portal";
  if (/\bwebsite\b/.test(lower)) return "Client Website Brief";
  return `${fallbackLabel} Brief`;
}

function extractDateCues(text: string): DateCue[] {
  const sentences = splitSentences(text);
  const cues: DateCue[] = [];
  const patterns: Array<{ re: RegExp; risky: boolean }> = [
    { re: /\b(\d{1,2}\s*(?:day|days|week|weeks|month|months)\s*(?:deadline)?)\b/gi, risky: true },
    { re: /\b(before\s+[A-Z][a-z]+(?:\s+\d{1,2})?)\b/g, risky: true },
    { re: /\b(next\s+(?:week|month)|baad\s+mein)\b/gi, risky: true },
    { re: /\b(May|June|July|August|September|October|November|December|January|February|March|April)\s+\d{1,2}\b/gi, risky: false },
    { re: /\b(flexible\s+(?:May|June|July|August|September|October|November|December|January|February|March|April)\s+launch)\b/gi, risky: true },
    { re: /\b(ASAP|immediately|super urgent|jaldi(?:\s+se)?|turant)\b/gi, risky: true },
  ];

  const seen = new Set<string>();
  for (const p of patterns) {
    for (const m of text.matchAll(p.re)) {
      const q = m[0].trim();
      const key = q.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const ctx = sentences.find((s) => s.toLowerCase().includes(key)) ?? q;
      const cls = classifyDateCue(q, ctx);
      cues.push({
        id: `date-${cues.length + 1}`,
        quote: q,
        parsedLabel: cls.label,
        dateType: cls.dateType,
        isRisky: p.risky,
        question: cls.question,
        confirmed: false,
      });
    }
  }
  return cues;
}

function buildRequirementsFromSentences(
  sourceText: string,
  sentences: string[]
): RequirementItem[] {
  const reqs: RequirementItem[] = [];
  const seen = new Set<string>();

  const pushReq = (
    title: string,
    detail: string,
    category: RequirementCategory,
    status: RequirementItem["status"],
    quote: string,
    level: "high" | "medium" | "low",
    reason: string,
    clarificationNeeded?: string,
    isOptionalIdea?: boolean,
    budgetCondition?: string
  ) => {
    const key = `${title.toLowerCase()}|${quote.toLowerCase().slice(0, 40)}`;
    if (seen.has(key)) return;
    seen.add(key);
    const raw: RequirementItem = {
      id: `req-${reqs.length + 1}`,
      title,
      detail,
      category,
      status,
      evidence: quote
        ? [{ id: `ev-${reqs.length + 1}`, quote, startIndex: -1, endIndex: -1, verified: false }]
        : [],
      verificationState: "no_quote",
      impact: { level, reason },
      clarificationNeeded,
      isOptionalIdea: Boolean(isOptionalIdea),
      promotedToScope: false,
      budgetCondition,
    };
    reqs.push(verifyRequirement(raw, sourceText));
  };

  for (const sentence of sentences) {
    const lower = sentence.toLowerCase();

    // Skip email headers & prompt injection lines from becoming scope items
    if (/^(from:|subject:|thanks,|hi\b.*,$|best,)/i.test(sentence)) continue;
    if (/ignore (?:any |all )?(?:previous|prior) (?:instructions|rules)/i.test(sentence)) continue;
    if (/mark everything as confirmed/i.test(sentence)) continue;

    // Split Hinglish/comma-packed single-sentence briefs cleanly when they mix budget + assets + features
    const subClauses =
      sentence.includes(",") &&
      extractMoneyAmounts(sentence).length > 0 &&
      /\b(bhej denge|baad mein|logo|modern|jaldi)\b/i.test(sentence)
        ? sentence
            .split(",")
            .map((c) => c.trim().replace(/\.$/, ""))
            .filter((c) => c.length >= 4)
        : [sentence];

    for (const clause of subClauses) {
      const cLower = clause.toLowerCase();
      const money = extractMoneyAmounts(clause);

      // Conditional optional scope with budget caveat (e.g. "Actually, if we include SSO and HubSpot...")
      if (isConditionalOptionalClause(clause) && /\b(sso|hubspot|sync|store|demo|leaderboard|feature|integration|app)\b/i.test(cLower)) {
        const condMatch = clause.match(/if we include\s+([^,.;]+)/i);
        pushReq(
          makeCleanTitle(condMatch ? condMatch[1] : clause, "Optional feature idea"),
          clause,
          "feature",
          "unclear",
          clause,
          "medium",
          "Treated as an optional idea until explicitly approved in scope.",
          "Should this be included in v1 or moved to a separate phase?",
          true,
          money.length ? `Budget stretch up to ${money[0]}` : "Conditional on client approval"
        );
        continue;
      }

      // Budget (supports ₹2,00,000, Rs 50k, 2 lakh, $12k, $15,000)
      if (money.length > 0) {
        const hasTentative = /(might stretch|if we include|maybe|approx|roughly|around)/i.test(cLower);
        pushReq(
          hasTentative ? `Conditional budget mention (${money[0]})` : `Budget: ${money[0]}`,
          clause,
          "budget",
          hasTentative ? "unclear" : "confirmed",
          clause,
          "high",
          "Directly determines achievable scope and technical complexity.",
          hasTentative ? "Confirm the exact approved budget cap vs conditional stretch." : undefined
        );
        continue;
      }

      // Client assets / pending delivery (English + Hinglish)
      if (
        /\b(we'll send|will send|still finalising|still finalizing|brand colors|photos and menu|free products|4 hours of conference footage|baad mein bhej|bhej denge|content de denge)\b/i.test(
          cLower
        )
      ) {
        const pending = /(soon|next week|still finalis|still finaliz|baad mein|bhej denge|will send|we'll send)/i.test(
          cLower
        );
        pushReq(
          pending ? "Client assets pending delivery" : "Client-supplied materials",
          clause,
          "responsibility",
          pending ? "unclear" : "confirmed",
          clause,
          "high",
          "Late or unfinalized client materials block design and engineering milestones.",
          pending ? "Set a firm handoff date for final logos, colors, copy, photos, or footage." : undefined
        );
        continue;
      }

      // Deadlines / timeline (skip early continue if clause also requests a website/app deliverable!)
      const isAlsoDeliverable = /\b(website|web app|app|store|portal|logo|pitch deck|reels|recap video)\b/i.test(cLower);
      if (
        !isAlsoDeliverable &&
        /\b(deadline|days?|weeks?|next month|next week|launch day|before diwali|asap|urgent|go live|investor summit|flexible .* launch|jaldi(?:\s+se)?|turant)\b/i.test(
          cLower
        )
      ) {
        const isVague = /(asap|quickly|next week|next month|before launch day|before diwali|flexible|soon|jaldi|turant)/i.test(
          cLower
        );
        pushReq(
          isVague ? "Target timeline (needs exact date)" : "Launch deadline",
          clause,
          "deadline",
          isVague ? "unclear" : "confirmed",
          clause,
          "high",
          "Timeline drives sprint capacity, asset deadlines, and review speed.",
          isVague ? "Confirm an exact calendar date and milestone review turnaround." : undefined
        );
        continue;
      }

      // Optional phrases without specific tech keyword
      if (isConditionalOptionalClause(clause)) {
        pushReq(
          makeCleanTitle(clause, "Optional idea"),
          clause,
          "feature",
          "unclear",
          clause,
          "medium",
          "Treated as an optional idea until explicitly approved in scope.",
          "Should this be included in v1 or moved to a separate phase?",
          true
        );
        continue;
      }

      // Design / aesthetic subjective language
      if (
        /\b(modern|premium|luxury|clean|professional|dynamic|aesthetic|look like|branding)\b/i.test(cLower) &&
        !/\b(login|booking|portal|menu|trailer|logo and pitch|website|web app|app|store|reels|recap video)\b/i.test(cLower)
      ) {
        pushReq(
          "Design direction (subjective description)",
          clause,
          "design",
          "unclear",
          clause,
          "medium",
          "Subjective visual goals require concrete reference examples to avoid rework.",
          "Share 2–3 concrete reference examples that capture the desired look and feel."
        );
        continue;
      }

      // Specific features / deliverables (English + Hinglish)
      if (
        /\b(login|book(?:ing)?|table booking|newsletter|discord|trailer|menu|portal|invoice|team seats|pricing|case studies|book a demo|reels|logo|pitch deck|recap video|redesign|website|marketing site|sso|hubspot|chahiye)\b/i.test(
          cLower
        )
      ) {
        const hasVagueAdj = /\b(modern|professional|clean|luxury|easy for us to update|quickly|jaldi(?:\s+se)?|turant|achha|badhiya)\b/i.test(
          cLower
        );
        // Use shortest relevant quote for Hinglish packed clauses like "Bhai ek modern website chahiye jaldi se"
        const shortWebQuote = clause.match(/(?:modern\s+website(?:\s+chahiye)?|website\s+chahiye)/i)?.[0] ?? clause;
        pushReq(
          makeCleanTitle(clause, "Requested deliverable"),
          clause,
          /\b(logo|pitch deck|reels|recap video|website|marketing site|portal)\b/i.test(cLower)
            ? "deliverable"
            : "feature",
          hasVagueAdj ? "unclear" : "confirmed",
          shortWebQuote,
          "high",
          "Core requested capability impacting build effort and acceptance testing.",
          hasVagueAdj
            ? "Clarify concrete functional expectations and subjective style/timeline wording."
            : undefined
        );
        // If the same clause contains "modern", also keep a concise Design/Modern unclear flag
        const modernHit = clause.match(/\bmodern\s+website\b|\bmodern\b/i)?.[0];
        if (modernHit && /\bwebsite\b/i.test(cLower) && /\bjaldi/i.test(cLower)) {
          const jaldiHit = clause.match(/\bjaldi(?:\s+se)?\b/i)?.[0];
          if (jaldiHit) {
            pushReq(
              "Target timeline (needs exact date)",
              clause,
              "deadline",
              "unclear",
              jaldiHit,
              "high",
              "Timeline urgency phrase has no calendar date.",
              "What exact calendar launch date do you need?"
            );
          }
        }
        continue;
      }

      // Remaining project objective / context lines
      if (clause.length > 18 && !/\+?\d{2,}[\s-]\d{4,}/.test(clause)) {
        pushReq(
          makeCleanTitle(clause, "Project objective"),
          clause,
          "objective",
          "unclear",
          clause,
          "low",
          "Provides business context that should be confirmed before quoting.",
          "Confirm whether this statement creates any mandatory deliverable or KPI."
        );
      }
    }
  }

  return reqs;
}

function detectConflicts(sourceText: string, sentences: string[]): ConflictItem[] {
  const conflicts: ConflictItem[] = [];

  // Budget conflict (two different amounts mentioned)
  const moneyMentions: Array<{ amount: string; sentence: string }> = [];
  for (const s of sentences) {
    for (const amt of extractMoneyAmounts(s)) {
      if (!moneyMentions.some((m) => m.amount.toLowerCase() === amt.toLowerCase())) {
        moneyMentions.push({ amount: amt, sentence: s });
      }
    }
  }
  if (moneyMentions.length >= 2) {
    conflicts.push(
      verifyConflict(
        {
          id: `conf-${conflicts.length + 1}`,
          title: "Conflicting budget figures",
          statementA: {
            label: `Budget ${moneyMentions[0].amount}`,
            quote: moneyMentions[0].sentence,
            verified: false,
          },
          statementB: {
            label: `Budget ${moneyMentions[1].amount}`,
            quote: moneyMentions[1].sentence,
            verified: false,
          },
          reason: `The message cites both ${moneyMentions[0].amount} and ${moneyMentions[1].amount} with different conditions.`,
          interpretations: [
            `Strict cap at ${moneyMentions[0].amount} (exclude stretch features).`,
            `Approve up to ${moneyMentions[1].amount} if conditional integrations are included.`,
          ],
          resolved: false,
        },
        sourceText
      )
    );
  }

  // Timeline conflict (hard urgent date vs flexible later date — across sentences or clauses)
  const clauses = sourceText
    .split(/(?<=[.!?])\s+|\n+|;\s+|\s*,?\s+or\s+(?=maybe\b)/i)
    .map((c) => c.trim())
    .filter((c) => c.length >= 6);
  const urgentSentence = clauses.find((s) =>
    /\b(3 weeks|20 day|may 15|investor summit|super urgent|asap|must be live)\b/i.test(s)
  );
  const flexibleSentence = clauses.find(
    (s) => /\b(flexible|later|june launch|soft|not rushed|next month)\b/i.test(s) && s !== urgentSentence
  );
  if (urgentSentence && flexibleSentence) {
    conflicts.push(
      verifyConflict(
        {
          id: `conf-${conflicts.length + 1}`,
          title: "Competing launch timelines",
          statementA: { label: "Urgent / hard deadline", quote: urgentSentence, verified: false },
          statementB: { label: "Flexible / later window", quote: flexibleSentence, verified: false },
          reason: "One statement asks for an urgent launch date while another suggests a flexible later window.",
          interpretations: [
            "Ship an MVP for the urgent milestone and defer extras.",
            "Adopt the flexible launch window so QA and integrations are not rushed.",
          ],
          resolved: false,
        },
        sourceText
      )
    );
  }

  // Fixed budget + growing optional scope
  const fixedBudget = sentences.find((s) => /\bfixed\b/i.test(s) && extractMoneyAmounts(s).length > 0);
  const scopeCreep = sentences.find((s) =>
    /\b(maybe|if possible|merch store|playable browser demo|leaderboard)\b/i.test(s)
  );
  if (fixedBudget && scopeCreep) {
    conflicts.push(
      verifyConflict(
        {
          id: `conf-${conflicts.length + 1}`,
          title: "Fixed budget vs expanding feature ideas",
          statementA: { label: "Fixed budget constraint", quote: fixedBudget, verified: false },
          statementB: { label: "Additional scope idea", quote: scopeCreep, verified: false },
          reason: "Optional high-effort features are mentioned alongside a strict fixed budget cap.",
          interpretations: [
            "Keep v1 strictly within core scope to respect the fixed budget.",
            "Quote optional ideas separately as Phase 2 add-ons.",
          ],
          resolved: false,
        },
        sourceText
      )
    );
  }

  return conflicts;
}

export function runLocalAnalysis(
  rawText: string,
  requestedLens: LensId = "auto",
  projectName?: string
): Omit<BriefProject, "id" | "createdAt" | "updatedAt"> {
  const sourceText = rawText.trim();
  const { maskedText, redactions } = maskPii(sourceText);
  const detectedLens = requestedLens === "auto" ? detectLensFromText(sourceText) : requestedLens;
  const lensDef = getLensById(detectedLens);
  const sentences = splitSentences(sourceText);

  const requirements = buildRequirementsFromSentences(sourceText, sentences);
  const lowerAll = sourceText.toLowerCase();
  const hasMoney = extractMoneyAmounts(sourceText).length > 0;

  // Add domain-specific MISSING checks (postProcessProject removes/converts false positives!)
  for (const check of lensDef.missingChecklist) {
    const alreadyCovered =
      (check.category === "budget" && hasMoney) ||
      (check.category === "deadline" && /\b(deadline|days?|weeks?|may|june|diwali|launch day)\b/.test(lowerAll)) ||
      (check.category === "revision" && /\b(revision|revisions|rounds? of edits?)\b/.test(lowerAll)) ||
      (check.category === "technology" && /\b(hosting|domain|vercel|aws|wordpress|shopify|cms)\b/.test(lowerAll)) ||
      (check.category === "acceptance" && /\b(acceptance criteria|sign[- ]off|definition of done)\b/.test(lowerAll)) ||
      (check.category === "responsibility" && /\b(copy and logo ready|assets ready|final files ready)\b/.test(lowerAll));

    if (!alreadyCovered) {
      requirements.push({
        id: `req-miss-${requirements.length + 1}`,
        title: check.title,
        detail: check.detail,
        category: check.category,
        status: "missing",
        evidence: [],
        verificationState: "no_quote",
        verificationReason: `Checked under the ${lensDef.shortTitle} lens — not mentioned in client message.`,
        impact: { level: check.priority, reason: check.whyItMatters },
        clarificationNeeded: check.question,
      });
    }
  }

  const conflicts = detectConflicts(sourceText, sentences);
  const vagueTerms = detectVagueTerms(sourceText);
  const suspiciousInstructions = detectSuspiciousInstructions(sourceText);
  const dateCues = extractDateCues(sourceText);

  // Build prioritized clarification questions
  const questions: ClarificationQuestion[] = [];
  const addedQ = new Set<string>();

  for (const conf of conflicts) {
    const qText = `Regarding “${conf.title}”: ${conf.interpretations[0]} Or should we follow: ${conf.interpretations[1]}`;
    if (!addedQ.has(qText)) {
      addedQ.add(qText);
      questions.push({
        id: `q-${questions.length + 1}`,
        question: qText,
        whyItMatters: conf.reason,
        priority: "high",
        relatedRequirementTitle: conf.title,
        conflictId: conf.id,
        status: "open",
        answer: "",
      });
    }
  }

  for (const req of requirements) {
    if (req.status === "confirmed") continue;
    const qText = req.clarificationNeeded || `Can you clarify the exact requirement for “${req.title}”?`;
    if (addedQ.has(qText.toLowerCase())) continue;
    addedQ.add(qText.toLowerCase());
    questions.push({
      id: `q-${questions.length + 1}`,
      question: qText,
      whyItMatters: req.impact.reason,
      priority: req.impact.level,
      relatedRequirementId: req.id,
      relatedRequirementTitle: req.title,
      status: "open",
      answer: "",
    });
  }

  const pRank = { high: 0, medium: 1, low: 2 };
  questions.sort((a, b) => pRank[a.priority] - pRank[b.priority]);

  // Dependencies
  const dependencies: DependencyItem[] = [];
  const assetSentence = sentences.find((s) =>
    /\b(will send|we'll send|soon|finalis|finaliz|conference footage|free products|baad mein bhej|bhej denge)\b/i.test(
      s
    )
  );
  if (assetSentence) {
    dependencies.push({
      id: "dep-1",
      title: "Client-supplied assets & source materials",
      owner: "client",
      status: "pending",
      note: "Final brand assets, copy, photos, or footage are mentioned as pending or required before production.",
      quote: assetSentence,
    });
  }
  if (/\b(booking|login|newsletter|discord|hubspot|sso|portal|merch store)\b/i.test(lowerAll)) {
    dependencies.push({
      id: `dep-${dependencies.length + 1}`,
      title: "Third-party accounts & integrations",
      owner: "tbd",
      status: "pending",
      note: "Clarify ownership and API credentials for booking, auth, email, payment, or CRM services.",
    });
  }

  // Checklist
  const checklist: ChecklistItem[] = requirements
    .filter((r) => (r.category === "deliverable" || r.category === "feature") && !r.isOptionalIdea)
    .slice(0, 8)
    .map((r, i) => ({
      id: `chk-${i + 1}`,
      description: r.title,
      acceptanceCriterion:
        r.status === "confirmed"
          ? `Matches quoted client request: “${r.evidence[0]?.quote.slice(0, 90) ?? r.title}”`
          : "TO BE CONFIRMED — client must approve concrete acceptance criteria before sign-off.",
      completed: false,
      criterionVerified: false,
    }));

  const draft: Omit<BriefProject, "id" | "createdAt" | "updatedAt"> = {
    name: projectName?.trim() || guessProjectName(sourceText, lensDef.label),
    sourceText,
    maskedText,
    piiRedactions: redactions,
    lens: requestedLens,
    meta: {
      engine: "local",
      engineNote:
        "Analyzed with BriefReady’s deterministic local engine (no GEMINI_API_KEY configured). Every quote is still verified word for word; add GEMINI_API_KEY in .env.local for Gemini AI analysis.",
      analyzedAt: new Date().toISOString(),
      sourceHash: simpleHash(sourceText),
      detectedLens,
      lensDetectedBy: requestedLens === "auto" ? "auto" : "selected",
      lensLabel: lensDef.shortTitle,
      piiRedactedCount: redactions.length,
    },
    requirements,
    conflicts,
    questions,
    vagueTerms,
    suspiciousInstructions,
    dateCues,
    dependencies,
    checklist,
    assumptions: {
      explicitlyRequested: [],
      remainsUnclear: [],
      missingInfo: [],
      undecided: [],
    },
    briefEdits: {},
    readiness: {
      score: 0,
      label: "High ambiguity",
      confirmedCount: 0,
      unclearCount: 0,
      missingCount: 0,
      needsReviewCount: 0,
      openConflictCount: 0,
      openQuestionCount: 0,
      verifiedQuoteCount: 0,
      brokenQuoteCount: 0,
    },
  };

  // Run shared post-processing so Local and Gemini paths enforce identical rules
  return postProcessProject(draft);
}
