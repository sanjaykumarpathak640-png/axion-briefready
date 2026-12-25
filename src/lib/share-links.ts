import { buildBriefSections } from "./brief-builder";
import { maskPii } from "./pii";
import type { BriefProject, BriefSections } from "./types";

const MAX_SAFE_HASH_LENGTH = 28000;

export interface SharedBriefSnapshot {
  name: string;
  lensLabel: string;
  readinessScore: number;
  readinessLabel: string;
  confirmedCount: number;
  openConflictCount: number;
  openQuestionCount: number;
  updatedAt: string;
  truncated?: boolean;
  sections: BriefSections;
}

export interface SharedAnswerPayload {
  projectId: string;
  projectName: string;
  truncated?: boolean;
  questions: Array<{
    id: string;
    question: string;
    whyItMatters: string;
    priority: "high" | "medium" | "low";
  }>;
}

function encodeUtf8Base64Url(json: string): string {
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeUtf8Base64Url(hash: string): string {
  const clean = hash.replace(/^#/, "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = clean + "=".repeat((4 - (clean.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function scrubPii(text: string): string {
  return maskPii(text).maskedText;
}

function scrubSections(sections: BriefSections, maxCharsPerSection?: number): BriefSections {
  const cap = (s: string) => {
    const clean = scrubPii(s);
    if (maxCharsPerSection && clean.length > maxCharsPerSection) {
      return `${clean.slice(0, maxCharsPerSection)}… (trimmed for share link length — export Markdown for full text)`;
    }
    return clean;
  };
  return {
    overview: cap(sections.overview),
    objectives: cap(sections.objectives),
    confirmedScope: cap(sections.confirmedScope),
    deliverables: cap(sections.deliverables),
    functionalRequirements: cap(sections.functionalRequirements),
    nonFunctionalRequirements: cap(sections.nonFunctionalRequirements),
    acceptanceCriteria: cap(sections.acceptanceCriteria),
    pendingDecisions: cap(sections.pendingDecisions),
    risksAndDependencies: cap(sections.risksAndDependencies),
    clientConfirmationRequirements: cap(sections.clientConfirmationRequirements),
  };
}

/**
 * Encodes a PII-scrubbed, incognito-safe brief snapshot into a URL hash.
 * Works completely without sender's localStorage. Safely caps overly long projects.
 */
export function buildBriefShareHash(project: BriefProject): string {
  const baseSections = buildBriefSections(project);
  let snapshot: SharedBriefSnapshot = {
    name: scrubPii(project.name),
    lensLabel: project.meta.lensLabel,
    readinessScore: project.readiness.score,
    readinessLabel: project.readiness.label,
    confirmedCount: project.readiness.confirmedCount,
    openConflictCount: project.readiness.openConflictCount,
    openQuestionCount: project.readiness.openQuestionCount,
    updatedAt: project.updatedAt,
    sections: scrubSections(baseSections),
  };

  let encoded = encodeUtf8Base64Url(JSON.stringify(snapshot));
  if (encoded.length > MAX_SAFE_HASH_LENGTH) {
    snapshot = {
      ...snapshot,
      truncated: true,
      sections: scrubSections(baseSections, 700),
    };
    encoded = encodeUtf8Base64Url(JSON.stringify(snapshot));
  }
  return encoded;
}

export function createBriefShareUrl(project: BriefProject): string {
  const encoded = buildBriefShareHash(project);
  return `${window.location.origin}/brief#${encoded}`;
}

export function parseBriefShareHash(hash: string): SharedBriefSnapshot | null {
  try {
    if (!hash || hash.length < 4) return null;
    const data = JSON.parse(decodeUtf8Base64Url(hash));
    if (!data?.name || !data?.sections) return null;
    return data as SharedBriefSnapshot;
  } catch {
    return null;
  }
}

export function buildAnswerLinkHash(project: BriefProject): string {
  const openQuestions = project.questions
    .filter((q) => q.status === "open")
    .map((q) => ({
      id: q.id,
      question: scrubPii(q.question),
      whyItMatters: scrubPii(q.whyItMatters),
      priority: q.priority,
    }));

  let payload: SharedAnswerPayload = {
    projectId: project.id,
    projectName: scrubPii(project.name),
    questions: openQuestions,
  };

  let encoded = encodeUtf8Base64Url(JSON.stringify(payload));
  if (encoded.length > MAX_SAFE_HASH_LENGTH) {
    payload = {
      ...payload,
      truncated: true,
      questions: openQuestions.slice(0, 20).map((q) => ({
        ...q,
        question: q.question.slice(0, 260),
        whyItMatters: q.whyItMatters.slice(0, 180),
      })),
    };
    encoded = encodeUtf8Base64Url(JSON.stringify(payload));
  }
  return encoded;
}

export function createAnswerLinkUrl(project: BriefProject): string {
  const encoded = buildAnswerLinkHash(project);
  return `${window.location.origin}/answer#${encoded}`;
}

export function parseAnswerLinkHash(hash: string): SharedAnswerPayload | null {
  try {
    if (!hash || hash.length < 4) return null;
    const data = JSON.parse(decodeUtf8Base64Url(hash));
    if (!data?.projectName || !Array.isArray(data?.questions)) return null;
    return data as SharedAnswerPayload;
  } catch {
    return null;
  }
}
