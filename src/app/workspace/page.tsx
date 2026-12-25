"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Menu, RefreshCw } from "lucide-react";
import { AnalyzingModal } from "@/components/AnalyzingModal";
import { DuplicateProjectDialog } from "@/components/DuplicateProjectDialog";
import { Header } from "@/components/Header";
import { LandingComposer } from "@/components/LandingComposer";
import { PrivacyPill } from "@/components/PrivacyPill";
import { ReadinessBreakdown } from "@/components/ReadinessBreakdown";
import { Stage1Understood } from "@/components/Stage1Understood";
import { Stage2Clarify } from "@/components/Stage2Clarify";
import { Stage3Scope } from "@/components/Stage3Scope";
import { Stage4Brief } from "@/components/Stage4Brief";
import { useToast } from "@/components/ToastProvider";
import { WorkspaceSidebar } from "@/components/WorkspaceSidebar";
import { applyClientAnswerToProject, type ReplyPreviewResult } from "@/lib/answer-resolution";
import { resolveConflictOnProject } from "@/lib/conflict-resolution";
import { maskPii } from "@/lib/pii";
import {
  getActiveProjectId,
  loadProjects,
  saveProjects,
  setActiveProjectId,
} from "@/lib/storage";
import type {
  AnalyzeApiResponse,
  BriefProject,
  BriefSections,
  ChecklistItem,
  ClarificationQuestion,
  LensId,
  RequirementItem,
  RequirementStatus,
} from "@/lib/types";
import { computeReadiness, simpleHash, verifyAllProjectEvidence, verifyRequirement } from "@/lib/verifier";

const STAGES = [
  { n: 1, title: "What we understood", short: "Understood" },
  { n: 2, title: "Key clarifications needed", short: "Clarify" },
  { n: 3, title: "Proposed scope & optional ideas", short: "Scope & ideas" },
  { n: 4, title: "Final developer-ready brief", short: "Final brief" },
] as const;

function WorkspaceInner() {
  const searchParams = useSearchParams();
  const { notify } = useToast();

  const [projects, setProjects] = useState<BriefProject[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [stage, setStage] = useState<1 | 2 | 3 | 4>(1);
  const [creatingNew, setCreatingNew] = useState(false);
  const [mobileDrawer, setMobileDrawer] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  // Composer state for creating a new project inside workspace
  const [newText, setNewText] = useState("");
  const [newName, setNewName] = useState("");
  const [newNameSource, setNewNameSource] = useState<"auto" | "user">("auto");
  const [newLens, setNewLens] = useState<LensId>("auto");
  const [aiMode, setAiMode] = useState<"gemini" | "local">("local");
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisDone, setAnalysisDone] = useState(false);
  const [duplicateProject, setDuplicateProject] = useState<BriefProject | null>(null);

  useEffect(() => {
    const loaded = loadProjects();
    setProjects(loaded);

    const urlId = searchParams.get("id");
    const savedId = getActiveProjectId();
    const initial =
      (urlId && loaded.find((p) => p.id === urlId)?.id) ||
      (savedId && loaded.find((p) => p.id === savedId)?.id) ||
      loaded[0]?.id ||
      null;
    setActiveId(initial);
    setHydrated(true);

    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => {
        if (d?.mode === "gemini") setAiMode("gemini");
      })
      .catch(() => {});
  }, [searchParams]);

  const activeProject = projects.find((p) => p.id === activeId) ?? null;

  function persist(next: BriefProject[]) {
    setProjects(next);
    saveProjects(next);
  }

  function updateActive(updater: (p: BriefProject) => BriefProject) {
    if (!activeId) return;
    const next = projects.map((p) => {
      if (p.id !== activeId) return p;
      const updated = updater(p);
      updated.readiness = computeReadiness(updated);
      updated.updatedAt = new Date().toISOString();
      return updated;
    });
    persist(next);
  }

  async function runAnalysis(text: string, name: string, lens: LensId, replaceId?: string) {
    setAnalyzing(true);
    setAnalysisDone(false);
    try {
      const started = Date.now();
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, projectName: name.trim() || undefined, domain: lens }),
      });
      const data = (await res.json()) as AnalyzeApiResponse & { error?: string };
      if (!res.ok || !data.project) throw new Error(data.error || "Analysis failed.");

      const elapsed = Date.now() - started;
      if (elapsed < 1000) await new Promise((r) => setTimeout(r, 1000 - elapsed));

      const now = new Date().toISOString();
      const targetId = replaceId || `proj-${Date.now()}`;
      const projectObj: BriefProject = {
        ...data.project,
        id: targetId,
        createdAt: replaceId ? activeProject?.createdAt ?? now : now,
        updatedAt: now,
      };

      const nextList = replaceId
        ? projects.map((p) => (p.id === replaceId ? projectObj : p))
        : [projectObj, ...projects];

      persist(nextList);
      setActiveId(targetId);
      setActiveProjectId(targetId);
      setCreatingNew(false);
      setStage(1);
      setNewText("");
      setNewName("");
      setAnalysisDone(true);

      if (data.warning) notify(data.warning, "info");
      else notify("Brief analyzed and quotes verified.", "success");

      setTimeout(() => setAnalyzing(false), 380);
    } catch (err) {
      setAnalyzing(false);
      notify(err instanceof Error ? err.message : "Could not analyze request.", "error");
    }
  }

  function handleUpdateSource(newSource: string) {
    updateActive((p) => {
      const masked = maskPii(newSource);
      const updated: BriefProject = {
        ...p,
        sourceText: newSource,
        maskedText: masked.maskedText,
        piiRedactions: masked.redactions,
      };
      const verified = verifyAllProjectEvidence(updated);
      updated.requirements = verified.requirements;
      updated.conflicts = verified.conflicts;
      return updated;
    });
    notify("Source updated — all quotations re-verified.", "info");
  }

  function handleUpdateRequirement(req: RequirementItem) {
    updateActive((p) => {
      const checked = verifyRequirement(req, p.sourceText);
      return {
        ...p,
        requirements: p.requirements.map((r) => (r.id === req.id ? checked : r)),
      };
    });
  }

  function handleAddRequirement(
    title: string,
    detail: string,
    status: RequirementStatus,
    quote: string
  ) {
    updateActive((p) => {
      const raw: RequirementItem = {
        id: `req-${Date.now()}`,
        title,
        detail,
        category: "feature",
        status,
        evidence: quote
          ? [{ id: `ev-${Date.now()}`, quote, startIndex: -1, endIndex: -1, verified: false }]
          : [],
        verificationState: "no_quote",
        impact: { level: "medium", reason: "Added manually during brief review." },
      };
      const checked = verifyRequirement(raw, p.sourceText);
      if (checked.status !== status) {
        notify("Downgraded to Needs check because quote was not found verbatim.", "info");
      } else {
        notify("Requirement added and checked.", "success");
      }
      return { ...p, requirements: [checked, ...p.requirements] };
    });
  }

  function handleDeleteRequirement(id: string) {
    updateActive((p) => ({
      ...p,
      requirements: p.requirements.filter((r) => r.id !== id),
    }));
  }

  function handleResolveConflict(
    id: string,
    payload: {
      resolved: boolean;
      resolutionType?: "option_a" | "option_b" | "custom";
      resolutionDecision?: string;
      decidedBy?: "user" | "client";
    }
  ) {
    updateActive((p) => resolveConflictOnProject(p, id, payload));
    notify(
      payload.resolved
        ? "Conflict resolved — linked requirements, question, brief, and score updated."
        : "Conflict reopened — linked items moved back to Unclear.",
      payload.resolved ? "success" : "info"
    );
  }

  function handleUpdateQuestion(q: ClarificationQuestion) {
    updateActive((p) => ({
      ...p,
      questions: p.questions.map((item) => (item.id === q.id ? q : item)),
    }));
  }

  function handleApplyAnswer(questionId: string, answer: string, action: "apply" | "reopen") {
    if (!activeProject) return;
    const res = applyClientAnswerToProject(activeProject, questionId, answer, action);
    if (res.outcome === "blocked_empty") {
      notify(res.message, "error");
      return;
    }
    const next = projects.map((p) => (p.id === activeProject.id ? res.project : p));
    persist(next);
    notify(
      res.message,
      res.outcome === "resolved" ? "success" : "info"
    );
  }

  function handleCommitReplyPreview(preview: ReplyPreviewResult) {
    if (!activeProject) return;
    const next = projects.map((p) => (p.id === activeProject.id ? preview.nextProject : p));
    persist(next);
    if (preview.resolvedCount > 0) {
      notify(
        `Applied ${preview.resolvedCount} clear answer(s)${
          preview.keptOpenCount > 0 ? ` · ${preview.keptOpenCount} kept open (vague/partial)` : ""
        }.`,
        "success"
      );
    } else if (preview.keptOpenCount > 0) {
      notify(
        `${preview.keptOpenCount} answer(s) were vague or partial — kept open and Unclear.`,
        "info"
      );
    }
  }

  function handleAddQuestion(q: Omit<ClarificationQuestion, "id">) {
    updateActive((p) => ({
      ...p,
      questions: [{ ...q, id: `q-${Date.now()}` }, ...p.questions],
    }));
    notify("Clarification question added.", "success");
  }

  function handleDeleteQuestion(id: string) {
    updateActive((p) => ({
      ...p,
      questions: p.questions.filter((q) => q.id !== id),
    }));
  }

  function handleUpdateChecklist(items: ChecklistItem[]) {
    updateActive((p) => ({ ...p, checklist: items }));
  }

  function handlePromoteIdea(req: RequirementItem, promote: boolean) {
    updateActive((p) => ({
      ...p,
      requirements: p.requirements.map((r) =>
        r.id === req.id ? { ...r, promotedToScope: promote } : r
      ),
    }));
    notify(promote ? "Promoted idea into core scope." : "Moved back to optional ideas.", "info");
  }

  function handleConfirmDateCue(id: string, confirmed: boolean) {
    updateActive((p) => ({
      ...p,
      dateCues: p.dateCues.map((d) => (d.id === id ? { ...d, confirmed } : d)),
    }));
  }

  function handleUpdateBriefSection(key: keyof BriefSections, value: string) {
    updateActive((p) => ({
      ...p,
      briefEdits: { ...p.briefEdits, [key]: value },
    }));
  }

  function handleResetBriefEdits() {
    updateActive((p) => ({ ...p, briefEdits: {} }));
  }

  function handleImportProjects(incoming: BriefProject[]) {
    const existingIds = new Map(projects.map((p) => [p.id, p]));
    for (const proj of incoming) {
      existingIds.set(proj.id, proj);
    }
    const merged = Array.from(existingIds.values());
    persist(merged);
    if (incoming[0]) {
      setActiveId(incoming[0].id);
      setActiveProjectId(incoming[0].id);
      setCreatingNew(false);
    }
    notify(`Imported ${incoming.length} project(s) successfully.`, "success");
  }

  const confirmedCount = activeProject?.readiness.confirmedCount ?? 0;
  const coreTotal = activeProject
    ? activeProject.requirements.filter((r) => !r.isOptionalIdea || r.promotedToScope).length
    : 0;
  const progressPct = coreTotal ? Math.round((confirmedCount / coreTotal) * 100) : 0;

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        compact
        showWorkspaceCta={false}
        rightSlot={
          <button
            type="button"
            onClick={() => setMobileDrawer(true)}
            className="btn-secondary h-10 w-10 shrink-0 p-0 sm:h-auto sm:w-auto sm:px-3 sm:py-1.5 sm:text-[13px] lg:hidden"
            aria-label="Open projects drawer"
            title="Projects"
          >
            <Menu className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Projects</span>
          </button>
        }
      />

      <div className="flex flex-1">
        <WorkspaceSidebar
          projects={projects}
          activeId={creatingNew ? null : activeId}
          mobileOpen={mobileDrawer}
          onCloseMobile={() => setMobileDrawer(false)}
          onSelect={(id) => {
            setActiveId(id);
            setActiveProjectId(id);
            setCreatingNew(false);
          }}
          onCreateNew={() => {
            setNewText("");
            setNewName("");
            setNewNameSource("auto");
            setCreatingNew(true);
          }}
          onRename={(id, name) => {
            persist(projects.map((p) => (p.id === id ? { ...p, name, updatedAt: new Date().toISOString() } : p)));
            notify("Project renamed.", "success");
          }}
          onDelete={(id) => {
            const next = projects.filter((p) => p.id !== id);
            persist(next);
            if (activeId === id) {
              const fallback = next[0]?.id ?? null;
              setActiveId(fallback);
              if (fallback) setActiveProjectId(fallback);
            }
            notify("Project deleted.", "info");
          }}
          onImportProjects={handleImportProjects}
        />

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {!hydrated ? (
            <div className="mx-auto max-w-4xl py-16 text-center text-[var(--t-muted)]">
              Loading workspace…
            </div>
          ) : creatingNew || !activeProject ? (
            <div className="mx-auto max-w-3xl space-y-5 pt-4">
              <div>
                <p className="br-kicker">New analysis</p>
                <h1 className="mt-1 font-display text-[2.2rem] leading-tight">
                  Analyze a new client request
                </h1>
                <p className="mt-1.5 text-[14.5px] text-[var(--t-muted)]">
                  Paste an email thread, chat transcript, or rough notes to extract verified requirements and spot conflicts.
                </p>
              </div>
              <LandingComposer
                value={newText}
                onChange={(t) => {
                  if (t !== newText && newNameSource === "auto" && newName) setNewName("");
                  setNewText(t);
                }}
                projectName={newName}
                onProjectNameChange={(n, src = "user") => {
                  setNewName(n);
                  setNewNameSource(src);
                }}
                lens={newLens}
                onLensChange={setNewLens}
                onAnalyze={() => {
                  const hash = simpleHash(newText);
                  const dup = projects.find(
                    (p) => p.meta.sourceHash === hash || simpleHash(p.sourceText) === hash
                  );
                  if (dup) {
                    setDuplicateProject(dup);
                    return;
                  }
                  void runAnalysis(newText, newNameSource === "user" ? newName : "", newLens);
                }}
                loading={analyzing}
                aiMode={aiMode}
              />
            </div>
          ) : (
            <div className="mx-auto max-w-[1140px] space-y-6">
              {/* Project title + Sticky Stage Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="br-kicker">{activeProject.meta.lensLabel}</p>
                  <h1 className="font-display text-[1.9rem] leading-tight sm:text-[2.25rem]">
                    {activeProject.name}
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    runAnalysis(
                      activeProject.sourceText,
                      activeProject.name,
                      activeProject.lens,
                      activeProject.id
                    )
                  }
                  className="btn-secondary no-print px-3.5 py-2 text-[13px]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Re-run analysis
                </button>
              </div>

              {/* Sticky Progress + 4 Stage Tabs */}
              <div
                id="stage-top"
                className="no-print sticky top-[70px] z-20 -mx-4 border-b border-[var(--t-line)] px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
                style={{ background: "color-mix(in srgb, var(--t-bg) 94%, transparent)" }}
              >
                <div className="mb-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <p className="text-[13.5px] font-semibold text-[var(--t-ink)]">
                    {confirmedCount} of {coreTotal} decisions confirmed
                  </p>
                  <div className="h-2 min-w-[120px] flex-1 overflow-hidden rounded-full bg-[var(--t-band)]">
                    <div
                      className="h-full rounded-full transition-[width] duration-500"
                      style={{
                        width: `${progressPct}%`,
                        background:
                          activeProject.readiness.score >= 70
                            ? "var(--t-ok)"
                            : activeProject.readiness.score >= 40
                            ? "var(--t-vague)"
                            : "var(--t-miss)",
                      }}
                    />
                  </div>
                  <span className="br-readout font-semibold tabular-nums">
                    Readiness: {activeProject.readiness.score}/100
                  </span>
                </div>
                <ReadinessBreakdown
                  readiness={activeProject.readiness}
                  onJumpStage={(s) => setStage(s)}
                />

                <nav
                  aria-label="Workspace stages"
                  className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2"
                >
                  {STAGES.map((st) => {
                    const active = stage === st.n;
                    return (
                      <button
                        key={st.n}
                        type="button"
                        onClick={() => {
                          setStage(st.n);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        aria-current={active ? "step" : undefined}
                        className="flex items-center gap-2 rounded-[10px] border px-3 py-2 text-left text-[13px] transition-colors"
                        style={{
                          borderColor: active ? "var(--t-accent)" : "var(--t-line)",
                          background: active ? "var(--t-paper)" : "transparent",
                          color: active ? "var(--t-ink)" : "var(--t-muted)",
                          fontWeight: active ? 600 : 500,
                        }}
                      >
                        <span
                          className="grid h-5 w-5 shrink-0 place-items-center rounded-full font-mono text-[11px]"
                          style={{
                            background: active ? "var(--t-ink)" : "var(--t-band)",
                            color: active ? "var(--t-bg)" : "var(--t-muted)",
                          }}
                        >
                          {st.n}
                        </span>
                        <span className="truncate">{st.short}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* Active Stage Panel */}
              <div className="pb-12">
                {stage === 1 && (
                  <Stage1Understood
                    project={activeProject}
                    onUpdateSource={handleUpdateSource}
                    onReanalyze={() =>
                      runAnalysis(
                        activeProject.sourceText,
                        activeProject.name,
                        activeProject.lens,
                        activeProject.id
                      )
                    }
                    onUpdateRequirement={handleUpdateRequirement}
                    onAddRequirement={handleAddRequirement}
                    onDeleteRequirement={handleDeleteRequirement}
                    onResolveConflict={handleResolveConflict}
                  />
                )}
                {stage === 2 && (
                  <Stage2Clarify
                    project={activeProject}
                    onUpdateQuestion={handleUpdateQuestion}
                    onApplyAnswer={handleApplyAnswer}
                    onCommitReplyPreview={handleCommitReplyPreview}
                    onAddQuestion={handleAddQuestion}
                    onDeleteQuestion={handleDeleteQuestion}
                  />
                )}
                {stage === 3 && (
                  <Stage3Scope
                    project={activeProject}
                    onUpdateChecklist={handleUpdateChecklist}
                    onPromoteIdea={handlePromoteIdea}
                    onConfirmDateCue={handleConfirmDateCue}
                  />
                )}
                {stage === 4 && (
                  <Stage4Brief
                    project={activeProject}
                    onUpdateBriefSection={handleUpdateBriefSection}
                    onResetBriefEdits={handleResetBriefEdits}
                  />
                )}
              </div>
              <footer className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-[var(--t-line)] pt-5 pb-8 text-[12.5px] text-[var(--t-faint)]">
                <span>BriefReady · Local-first workspace with verbatim quote verification.</span>
                <PrivacyPill />
              </footer>
            </div>
          )}
        </main>
      </div>

      <AnalyzingModal open={analyzing} done={analysisDone} />
      <DuplicateProjectDialog
        existing={duplicateProject}
        onCancel={() => setDuplicateProject(null)}
        onOpenExisting={(existing) => {
          setDuplicateProject(null);
          setActiveId(existing.id);
          setActiveProjectId(existing.id);
          setCreatingNew(false);
          setStage(1);
        }}
        onCreateCopy={() => {
          setDuplicateProject(null);
          void runAnalysis(newText, newName, newLens);
        }}
      />
    </div>
  );
}

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center text-[var(--t-muted)]">
          Loading BriefReady workspace…
        </div>
      }
    >
      <WorkspaceInner />
    </Suspense>
  );
}
