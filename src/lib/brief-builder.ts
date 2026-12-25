import { getLensById } from "./lenses";
import type { BriefProject, BriefSections } from "./types";
import { computeReadiness } from "./verifier";

const TBC = "TO BE CONFIRMED";

function hasOpenConflict(project: BriefProject, reqId: string, conflictIds?: string[]): boolean {
  const openIds = new Set(project.conflicts.filter((c) => !c.resolved).map((c) => c.id));
  if (!openIds.size) return false;
  if (conflictIds?.some((id) => openIds.has(id))) return true;
  return false;
}

export function buildBriefSections(project: BriefProject): BriefSections {
  const core = project.requirements.filter(
    (r) => !r.excluded && (!r.isOptionalIdea || r.promotedToScope)
  );
  const excluded = project.requirements.filter((r) => Boolean(r.excluded));
  const confirmed = core.filter(
    (r) => r.status === "confirmed" && !hasOpenConflict(project, r.id, r.conflictIds)
  );
  const unclear = core.filter(
    (r) =>
      r.status === "unclear" ||
      r.status === "needs_review" ||
      (r.status === "confirmed" && hasOpenConflict(project, r.id, r.conflictIds))
  );
  const missing = core.filter((r) => r.status === "missing");

  const formatEvidence = (r: (typeof confirmed)[number]) => {
    if (r.decision) {
      return `(Client answer - not a quote from the original message: “${r.decision.text}”)`;
    }
    return r.evidence[0]?.quote ? `Evidence: “${r.evidence[0].quote}”` : "";
  };

  const objectivesList = confirmed
    .filter((r) => r.category === "objective" || r.category === "budget" || r.category === "deadline")
    .map((r) => `• ${r.title} — ${formatEvidence(r)}`);

  const scopeList = confirmed.map((r) => `• ${r.title} — ${formatEvidence(r)}`);

  const deliverablesList = project.checklist.map(
    (c) => `• [${c.completed ? "x" : " "}] ${c.description}`
  );

  const functionalList = confirmed
    .filter((r) => r.category === "feature" || r.category === "deliverable" || r.category === "technology")
    .map((r) => `• ${r.title}`);

  const nonFunctionalList = core
    .filter((r) => r.category === "design" || r.category === "revision")
    .map((r) => `• ${r.title} (${r.status === "confirmed" ? "Confirmed" : TBC})`);

  const acceptanceList = project.checklist.map(
    (c) => `• ${c.description}: ${c.acceptanceCriterion} (${c.criterionVerified ? "Verified" : TBC})`
  );

  const pendingList = [
    ...project.conflicts
      .filter((c) => !c.resolved)
      .map((c) => `• CONFLICT: ${c.title} — ${c.reason} (${TBC})`),
    ...unclear.map(
      (r) =>
        `• ${r.status === "needs_review" ? "NEEDS CHECK" : "UNCLEAR"}: ${r.title}${
          r.verificationReason === "Conflicts with another statement"
            ? " — Conflicts with another statement"
            : r.clarificationNeeded
            ? ` — ${r.clarificationNeeded}`
            : ""
        } (${TBC})`
    ),
    ...missing.map((r) => `• MISSING: ${r.title} (${TBC})`),
    ...excluded.map(
      (r) =>
        `• EXCLUDED / DEFERRED: ${r.title}${
          r.decision ? ` — ${r.decision.decidedBy} decision: ${r.decision.text}` : ""
        }`
    ),
  ];

  const riskList = [
    ...project.dependencies.map((d) => `• [${d.status.toUpperCase()}] ${d.title} (Owner: ${d.owner}) — ${d.note}`),
    ...project.dateCues
      .filter((d) => d.isRisky && !d.confirmed)
      .map((d) => `• Unconfirmed ${d.parsedLabel.toLowerCase()}: “${d.quote}” — ${d.question}`),
  ];

  const clientConfirmList = project.questions
    .filter((q) => q.status === "open")
    .map((q) => `• [${q.priority.toUpperCase()}] ${q.question}`);

  const defaults: BriefSections = {
    overview: `${project.name} (${project.meta.lensLabel}). Engine: ${
      project.meta.engine === "gemini" ? `Google Gemini (${project.meta.model ?? "AI"})` : "Local Analyzer"
    }. Readiness: ${project.readiness.score}/100 (${project.readiness.label}). ${
      confirmed.length
    } confirmed requirements; ${unclear.length + missing.length} items remain pending confirmation.`,
    objectives: objectivesList.length ? objectivesList.join("\n") : TBC,
    confirmedScope: scopeList.length ? scopeList.join("\n") : `No requirements currently verified as confirmed. ${TBC}.`,
    deliverables: deliverablesList.length ? deliverablesList.join("\n") : TBC,
    functionalRequirements: functionalList.length ? functionalList.join("\n") : TBC,
    nonFunctionalRequirements: nonFunctionalList.length ? nonFunctionalList.join("\n") : TBC,
    acceptanceCriteria: acceptanceList.length ? acceptanceList.join("\n") : TBC,
    pendingDecisions: pendingList.length ? pendingList.join("\n") : "None — all decisions resolved.",
    risksAndDependencies: riskList.length ? riskList.join("\n") : "None flagged.",
    clientConfirmationRequirements: clientConfirmList.length ? clientConfirmList.join("\n") : "All client questions resolved.",
  };

  return {
    overview: project.briefEdits.overview ?? defaults.overview,
    objectives: project.briefEdits.objectives ?? defaults.objectives,
    confirmedScope: project.briefEdits.confirmedScope ?? defaults.confirmedScope,
    deliverables: project.briefEdits.deliverables ?? defaults.deliverables,
    functionalRequirements: project.briefEdits.functionalRequirements ?? defaults.functionalRequirements,
    nonFunctionalRequirements: project.briefEdits.nonFunctionalRequirements ?? defaults.nonFunctionalRequirements,
    acceptanceCriteria: project.briefEdits.acceptanceCriteria ?? defaults.acceptanceCriteria,
    pendingDecisions: project.briefEdits.pendingDecisions ?? defaults.pendingDecisions,
    risksAndDependencies: project.briefEdits.risksAndDependencies ?? defaults.risksAndDependencies,
    clientConfirmationRequirements:
      project.briefEdits.clientConfirmationRequirements ?? defaults.clientConfirmationRequirements,
  };
}

export function formatBriefMarkdown(project: BriefProject): string {
  const sections = buildBriefSections(project);
  const lens = getLensById(project.meta.detectedLens);

  return `# ${project.name}

> **Project type:** ${lens.shortTitle}
> **Readiness:** ${project.readiness.score}/100 (${project.readiness.label})
> **Engine:** ${project.meta.engine === "gemini" ? `Google Gemini (${project.meta.model ?? "AI"})` : "BriefReady Local Analyzer"}
> **Verified quotes:** ${project.readiness.verifiedQuoteCount} verified / ${project.readiness.brokenQuoteCount} unverified
> **Generated:** ${new Date(project.updatedAt).toLocaleString()}

---

## 1. Project Overview
${sections.overview}

## 2. Project Objectives
${sections.objectives}

## 3. Confirmed Scope
${sections.confirmedScope}

## 4. Deliverables Checklist
${sections.deliverables}

## 5. Functional Requirements
${sections.functionalRequirements}

## 6. Non-Functional Requirements
${sections.nonFunctionalRequirements}

## 7. Acceptance Criteria
${sections.acceptanceCriteria}

## 8. Pending Decisions
${sections.pendingDecisions}

## 9. Risks & Dependencies
${sections.risksAndDependencies}

## 10. Client Confirmation Requirements
${sections.clientConfirmationRequirements}

---

## Original Client Message
> ${project.sourceText.replace(/\n/g, "\n> ")}
`;
}

export function buildDeveloperPrompt(project: BriefProject): string {
  const sections = buildBriefSections(project);
  return `You are building "${project.name}" (${project.meta.lensLabel}).

Rules:
- Implement ONLY items listed under Confirmed Scope and Functional Requirements.
- Do NOT include items under Open / Pending Decisions or unpromoted optional ideas.
- Do NOT guess or invent anything labeled TO BE CONFIRMED; leave clear placeholders or ask before deciding.

### Confirmed Scope
${sections.confirmedScope}

### Functional Requirements
${sections.functionalRequirements}

### Deliverables
${sections.deliverables}

### Acceptance Criteria
${sections.acceptanceCriteria}

### Open / Pending Decisions (Do NOT assume)
${sections.pendingDecisions}

### Risks & Dependencies
${sections.risksAndDependencies}`;
}

export function formatQuestions(
  project: BriefProject,
  format: "email" | "bullets" | "markdown"
): string {
  const open = project.questions.filter((q) => q.status === "open");
  if (!open.length) return "No open clarification questions.";

  if (format === "bullets") {
    return open.map((q) => `• [${q.priority.toUpperCase()}] ${q.question}`).join("\n");
  }
  if (format === "markdown") {
    return [
      `### Clarification Questions — ${project.name}`,
      "",
      ...open.map(
        (q, i) =>
          `${i + 1}. **[${q.priority.toUpperCase()}]** ${q.question}\n   - *Why it matters:* ${q.whyItMatters}`
      ),
    ].join("\n");
  }
  return [
    `Hi,`,
    ``,
    `Thanks for sending over the details for ${project.name}. Before I lock in the quote and schedule, could you clarify a few quick points?`,
    ``,
    ...open.map((q, i) => `${i + 1}. ${q.question}`),
    ``,
    `Once these are confirmed, I'll send the final project brief and start timeline.`,
    ``,
    `Best regards,`,
  ].join("\n");
}

/**
 * Validates imported JSON before replacing existing project workspace data.
 */
export function validateImportedProjectJson(raw: string):
  | {
      ok: true;
      projects: BriefProject[];
    }
  | {
      ok: false;
      error: string;
    } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "File is not valid JSON." };
  }

  const list: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed &&
      typeof parsed === "object" &&
      "projects" in parsed &&
      Array.isArray((parsed as { projects: unknown[] }).projects)
    ? (parsed as { projects: unknown[] }).projects
    : parsed && typeof parsed === "object" && "sourceText" in parsed
    ? [parsed]
    : [];

  if (!list.length) {
    return {
      ok: false,
      error: "JSON must contain a BriefReady project object or an array of projects.",
    };
  }

  const validated: BriefProject[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") {
      return { ok: false, error: "One or more entries in the JSON are not valid objects." };
    }
    const obj = item as Partial<BriefProject>;
    if (typeof obj.name !== "string" || typeof obj.sourceText !== "string") {
      return {
        ok: false,
        error: "Each project must include string fields: `name` and `sourceText`.",
      };
    }
    if (
      !Array.isArray(obj.requirements) ||
      !Array.isArray(obj.questions) ||
      !Array.isArray(obj.checklist)
    ) {
      return {
        ok: false,
        error: "Each project must include `requirements`, `questions`, and `checklist` arrays.",
      };
    }
    const safeProject: BriefProject = {
      id:
        typeof obj.id === "string" && obj.id
          ? obj.id
          : `proj-${Date.now()}-${validated.length}`,
      name: obj.name,
      sourceText: obj.sourceText,
      maskedText: typeof obj.maskedText === "string" ? obj.maskedText : obj.sourceText,
      piiRedactions: Array.isArray(obj.piiRedactions) ? obj.piiRedactions : [],
      lens: obj.lens ?? "auto",
      meta: obj.meta ?? {
        engine: "local",
        engineNote: "Imported project data.",
        analyzedAt: new Date().toISOString(),
        sourceHash: "",
        detectedLens: "web_dev",
        lensDetectedBy: "auto",
        lensLabel: "Web & app development",
        piiRedactedCount: 0,
      },
      requirements: obj.requirements,
      conflicts: Array.isArray(obj.conflicts) ? obj.conflicts : [],
      questions: obj.questions,
      vagueTerms: Array.isArray(obj.vagueTerms) ? obj.vagueTerms : [],
      suspiciousInstructions: Array.isArray(obj.suspiciousInstructions)
        ? obj.suspiciousInstructions
        : [],
      dateCues: Array.isArray(obj.dateCues) ? obj.dateCues : [],
      dependencies: Array.isArray(obj.dependencies) ? obj.dependencies : [],
      checklist: obj.checklist,
      assumptions: obj.assumptions ?? {
        explicitlyRequested: [],
        remainsUnclear: [],
        missingInfo: [],
        undecided: [],
      },
      briefEdits: obj.briefEdits && typeof obj.briefEdits === "object" ? obj.briefEdits : {},
      readiness:
        obj.readiness ??
        computeReadiness({
          requirements: obj.requirements,
          conflicts: Array.isArray(obj.conflicts) ? obj.conflicts : [],
          questions: obj.questions,
        }),
      createdAt:
        typeof obj.createdAt === "string" ? obj.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    safeProject.readiness = computeReadiness(safeProject);
    validated.push(safeProject);
  }

  return { ok: true, projects: validated };
}

export function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
