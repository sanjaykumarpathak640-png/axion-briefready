export type LensId = "auto" | "web_dev" | "creator" | "video_editor" | "designer";

export type RequirementStatus = "confirmed" | "unclear" | "missing" | "needs_review";

export type RequirementCategory =
  | "objective"
  | "feature"
  | "deliverable"
  | "technology"
  | "design"
  | "budget"
  | "deadline"
  | "responsibility"
  | "revision"
  | "acceptance"
  | "scope_constraint";

export type PriorityLevel = "high" | "medium" | "low";

export type VerificationState = "verified" | "unverified" | "invalidated" | "no_quote";

export type DateCueType =
  | "project_deadline"
  | "client_asset_delivery"
  | "meeting_event"
  | "approval_date";

export interface UserDecision {
  text: string;
  decidedBy: "user" | "client";
  decidedAt: string;
  conflictId?: string;
}

export interface EvidenceQuote {
  id: string;
  quote: string;
  startIndex: number; // -1 if not found verbatim
  endIndex: number;   // -1 if not found verbatim
  verified: boolean;
  note?: string;
}

export interface RequirementItem {
  id: string;
  title: string;
  detail: string;
  category: RequirementCategory;
  status: RequirementStatus;
  originalStatus?: RequirementStatus;
  previousStatus?: RequirementStatus;
  previousDetail?: string;
  previousClarificationNeeded?: string;
  evidence: EvidenceQuote[];
  verificationState: VerificationState;
  verificationReason?: string;
  impact: {
    level: PriorityLevel;
    reason: string;
  };
  clarificationNeeded?: string;
  isOptionalIdea?: boolean;
  promotedToScope?: boolean;
  excluded?: boolean;
  budgetCondition?: string;
  conflictIds?: string[];
  decision?: UserDecision;
  lastEditedAt?: string;
}

export interface ConflictItem {
  id: string;
  title: string;
  statementA: { label: string; quote: string; verified: boolean };
  statementB: { label: string; quote: string; verified: boolean };
  reason: string;
  interpretations: string[];
  naturalQuestion?: string;
  resolved: boolean;
  resolutionNote?: string;
  resolutionType?: "option_a" | "option_b" | "custom";
  resolutionDecision?: string;
  decidedBy?: "user" | "client";
  resolvedAt?: string;
}

export interface ClarificationQuestion {
  id: string;
  question: string;
  whyItMatters: string;
  priority: PriorityLevel;
  relatedRequirementId?: string;
  relatedRequirementTitle?: string;
  conflictId?: string;
  status: "open" | "resolved";
  answer: string;
  answerQuality?: "empty" | "vague" | "partial" | "clear";
  answerFeedback?: string;
  answeredAt?: string;
}

export interface VagueTermFlag {
  id: string;
  term: string;
  quote: string;
  whyRisky: string;
  suggestedReply: string;
}

export interface SuspiciousInstruction {
  id: string;
  quote: string;
  reason: string;
}

export interface DateCue {
  id: string;
  quote: string;
  parsedLabel: string;
  dateType?: DateCueType;
  isRisky: boolean;
  question: string;
  confirmed: boolean;
  confirmedValue?: string;
}

export interface ChecklistItem {
  id: string;
  description: string;
  acceptanceCriterion: string;
  completed: boolean;
  criterionVerified: boolean;
  verifiedAgainstText?: string; // Invalidated automatically if acceptanceCriterion changes
  lastEditedAt?: string;
}

export interface DependencyItem {
  id: string;
  title: string;
  owner: "client" | "team" | "third_party" | "tbd";
  status: "ready" | "pending" | "blocked";
  note: string;
  quote?: string;
}

export interface PiiRedaction {
  token: string;
  kind: "email" | "phone" | "url_secret" | "id";
  original: string;
}

export interface BriefSections {
  overview: string;
  objectives: string;
  confirmedScope: string;
  deliverables: string;
  functionalRequirements: string;
  nonFunctionalRequirements: string;
  acceptanceCriteria: string;
  pendingDecisions: string;
  risksAndDependencies: string;
  clientConfirmationRequirements: string;
}

export interface AnalysisMeta {
  engine: "gemini" | "local";
  model?: string;
  engineNote: string;
  analyzedAt: string;
  sourceHash: string;
  detectedLens: Exclude<LensId, "auto">;
  lensDetectedBy: "selected" | "auto";
  lensLabel: string;
  piiRedactedCount: number;
  fallbackReason?: string;
}

export interface ReadinessPenalty {
  label: string;
  count: number;
  points: number;
}

export interface ReadinessAction {
  title: string;
  impact: string;
  pointsGain: number;
  stage: 1 | 2 | 3;
}

export interface ReadinessMetrics {
  score: number; // 0..100
  baseScore?: number; // earned points before deductions
  rawTotal?: number;  // baseScore + sum(breakdown.points), before clamping 0..100
  label: "Ready to build" | "Mostly clear" | "Needs clarification" | "High ambiguity";
  confirmedCount: number;
  unclearCount: number;
  missingCount: number;
  needsReviewCount: number;
  optionalIdeaCount?: number;
  excludedCount?: number;
  openConflictCount: number;
  openQuestionCount: number;
  verifiedQuoteCount: number;
  brokenQuoteCount: number;
  breakdown?: ReadinessPenalty[];
  topActions?: ReadinessAction[];
}

export interface BriefProject {
  id: string;
  name: string;
  sourceText: string;
  maskedText: string;
  piiRedactions: PiiRedaction[];
  lens: LensId;
  meta: AnalysisMeta;
  requirements: RequirementItem[];
  conflicts: ConflictItem[];
  questions: ClarificationQuestion[];
  vagueTerms: VagueTermFlag[];
  suspiciousInstructions: SuspiciousInstruction[];
  dateCues: DateCue[];
  dependencies: DependencyItem[];
  checklist: ChecklistItem[];
  assumptions: {
    explicitlyRequested: string[];
    remainsUnclear: string[];
    missingInfo: string[];
    undecided: string[];
  };
  briefEdits: Partial<BriefSections>;
  readiness: ReadinessMetrics;
  createdAt: string;
  updatedAt: string;
}

export interface AnalyzeApiResponse {
  project: Omit<BriefProject, "id" | "createdAt" | "updatedAt">;
  warning?: string;
}
