import { runLocalAnalysis } from "./local-analyzer";
import { RICH_CONVERSATION_SAMPLE, SAMPLE_BRIEFS } from "./samples";
import type { BriefProject } from "./types";

const PROJECTS_KEY = "briefready:projects:v1";
const ACTIVE_ID_KEY = "briefready:active-project:v1";
const DRAFT_KEY = "briefready:draft:v1";
const DRAFT_NAME_KEY = "briefready:draft-name:v1";
const LENS_KEY = "briefready:lens";

export function createSeedProjects(): BriefProject[] {
  const now = new Date().toISOString();
  const s1 = runLocalAnalysis(SAMPLE_BRIEFS[0].text, "web_dev", SAMPLE_BRIEFS[0].projectName);
  const s2 = runLocalAnalysis(RICH_CONVERSATION_SAMPLE.text, "web_dev", RICH_CONVERSATION_SAMPLE.projectName);
  return [
    {
      ...s2,
      id: "seed-saas-portal",
      createdAt: now,
      updatedAt: now,
    },
    {
      ...s1,
      id: "seed-yoga-studio",
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function loadProjects(): BriefProject[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(PROJECTS_KEY);
    if (!raw) {
      const seeded = createSeedProjects();
      saveProjects(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as BriefProject[];
  } catch {
    return [];
  }
}

export function saveProjects(projects: BriefProject[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  } catch {
    // Ignore storage quota errors safely
  }
}

export function getActiveProjectId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(ACTIVE_ID_KEY);
  } catch {
    return null;
  }
}

export function setActiveProjectId(id: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACTIVE_ID_KEY, id);
  } catch {}
}

export function saveDraft(text: string, name: string, lens: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DRAFT_KEY, text);
    window.localStorage.setItem(DRAFT_NAME_KEY, name);
    window.localStorage.setItem(LENS_KEY, lens);
  } catch {}
}

export function loadDraft(): { text: string; name: string; lens: string } {
  if (typeof window === "undefined") return { text: "", name: "", lens: "auto" };
  try {
    return {
      text: window.localStorage.getItem(DRAFT_KEY) ?? "",
      name: window.localStorage.getItem(DRAFT_NAME_KEY) ?? "",
      lens: window.localStorage.getItem(LENS_KEY) ?? "auto",
    };
  } catch {
    return { text: "", name: "", lens: "auto" };
  }
}

export function clearAllSavedData() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PROJECTS_KEY);
    window.localStorage.removeItem(ACTIVE_ID_KEY);
    window.localStorage.removeItem(DRAFT_KEY);
    window.localStorage.removeItem(DRAFT_NAME_KEY);
  } catch {}
}
