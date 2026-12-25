"use client";

import { useState } from "react";
import { Copy, Download, FileJson, Link2, Printer, RotateCcw } from "lucide-react";
import {
  buildBriefSections,
  buildDeveloperPrompt,
  formatBriefMarkdown,
  triggerFileDownload,
} from "@/lib/brief-builder";
import { getLensById } from "@/lib/lenses";
import { createBriefShareUrl } from "@/lib/share-links";
import type { BriefProject, BriefSections } from "@/lib/types";
import { useToast } from "./ToastProvider";

interface Stage4BriefProps {
  project: BriefProject;
  onUpdateBriefSection: (key: keyof BriefSections, value: string) => void;
  onResetBriefEdits: () => void;
}

const SECTION_FIELDS: Array<{ key: keyof BriefSections; label: string; hint: string }> = [
  { key: "overview", label: "1. Project overview", hint: "High-level summary & readiness status" },
  { key: "objectives", label: "2. Project objectives", hint: "Verified goals, budget, and timeline targets" },
  { key: "confirmedScope", label: "3. Confirmed scope", hint: "Only requirements backed by verbatim quotes" },
  { key: "deliverables", label: "4. Deliverables", hint: "Synced from Stage 3 deliverables checklist" },
  { key: "functionalRequirements", label: "5. Functional requirements", hint: "Verified features & technical capabilities" },
  { key: "nonFunctionalRequirements", label: "6. Non-functional requirements", hint: "Design quality, revisions & constraints" },
  { key: "acceptanceCriteria", label: "7. Acceptance criteria", hint: "Verification gates before final sign-off" },
  { key: "pendingDecisions", label: "8. Pending decisions", hint: "Unresolved conflicts, unclear & missing items" },
  { key: "risksAndDependencies", label: "9. Risks and dependencies", hint: "Pending assets, accounts & unconfirmed dates" },
  { key: "clientConfirmationRequirements", label: "10. Client confirmation requirements", hint: "Open questions requiring client approval" },
];

export function Stage4Brief({
  project,
  onUpdateBriefSection,
  onResetBriefEdits,
}: Stage4BriefProps) {
  const { notify } = useToast();
  const [showPrompt, setShowPrompt] = useState(false);

  const sections = buildBriefSections(project);
  const lens = getLensById(project.meta.detectedLens);
  const hasEdits = Object.keys(project.briefEdits).length > 0;
  const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "briefready-project";

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      notify(`${label} copied to clipboard.`, "success");
    } catch {
      notify("Clipboard access failed.", "error");
    }
  }

  function downloadMarkdown() {
    triggerFileDownload(`${slug}.md`, formatBriefMarkdown(project), "text/markdown;charset=utf-8");
    notify("Downloaded Markdown project brief.", "success");
  }

  function downloadJson() {
    triggerFileDownload(`${slug}.json`, JSON.stringify(project, null, 2), "application/json");
    notify("Exported project JSON.", "success");
  }

  async function shareReadOnlyLink() {
    const url = createBriefShareUrl(project);
    await copyText(url, "Read-only share link");
  }

  const devPrompt = buildDeveloperPrompt(project);

  return (
    <section aria-labelledby="stage-4-title" className="space-y-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className="inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider"
            style={{
              background: "var(--t-accent-soft)",
              color: "var(--t-accent)",
              borderColor: "color-mix(in srgb, var(--t-accent) 40%, transparent)",
            }}
          >
            STAGE 4
          </span>
          <span className="rounded-full border border-[var(--t-line)] px-2.5 py-0.5 text-[12px] text-[var(--t-muted)]">
            Project type: {lens.shortTitle}
          </span>
        </div>
        <h2 id="stage-4-title" className="font-display text-[2rem] leading-tight sm:text-[2.4rem]">
          {lens.briefTitle}
        </h2>
        <p className="max-w-[68ch] text-[14.5px] text-[var(--t-muted)]">
          Every field below is editable. Unverified or missing decisions remain clearly marked{" "}
          <strong className="font-mono text-[12.5px] text-[var(--t-ink)]">TO BE CONFIRMED</strong>{" "}
          so nothing is assumed silently.
        </p>
      </header>

      {/* Export Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={downloadMarkdown} className="btn-primary min-h-[38px] px-4 py-2 text-[13.5px]">
            <Download className="h-4 w-4" />
            Download Markdown
          </button>
          <button type="button" onClick={downloadJson} className="btn-secondary min-h-[38px] px-3.5 py-2 text-[13.5px]">
            <FileJson className="h-4 w-4" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => copyText(formatBriefMarkdown(project), "Project brief")}
            className="btn-secondary min-h-[38px] px-3.5 py-2 text-[13.5px]"
          >
            <Copy className="h-4 w-4" />
            Copy brief
          </button>
          <button
            type="button"
            onClick={shareReadOnlyLink}
            className="btn-secondary min-h-[38px] px-3.5 py-2 text-[13.5px]"
          >
            <Link2 className="h-4 w-4" />
            Share link
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-secondary min-h-[38px] px-3.5 py-2 text-[13.5px]"
          >
            <Printer className="h-4 w-4" />
            Print / PDF
          </button>
        </div>

        {hasEdits && (
          <button
            type="button"
            onClick={() => {
              onResetBriefEdits();
              notify("Brief reset to live verified data.", "info");
            }}
            className="btn-quiet px-3 py-1.5 text-[13px]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset manual edits
          </button>
        )}
      </div>

      {/* Editable Brief Document */}
      <div className="br-card space-y-5 p-5 sm:p-8">
        <div className="border-b border-[var(--t-line)] pb-4">
          <h3 className="font-display text-[1.9rem] leading-tight text-[var(--t-ink)]">
            {project.name}
          </h3>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[12px] text-[var(--t-muted)]">
            <span>Readiness: {project.readiness.score}/100 ({project.readiness.label})</span>
            <span>Confirmed: {project.readiness.confirmedCount}</span>
            <span>Open conflicts: {project.readiness.openConflictCount}</span>
            <span>Open questions: {project.readiness.openQuestionCount}</span>
          </div>
        </div>

        {SECTION_FIELDS.map((field) => {
          const val = sections[field.key];
          return (
            <div key={field.key} className="space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <label
                  htmlFor={`brief-${field.key}`}
                  className="font-display text-[1.25rem] text-[var(--t-ink)]"
                >
                  {field.label}
                </label>
                <span className="text-[12px] text-[var(--t-faint)]">{field.hint}</span>
              </div>
              <textarea
                id={`brief-${field.key}`}
                value={val}
                onChange={(e) => onUpdateBriefSection(field.key, e.target.value)}
                rows={Math.max(2, Math.min(10, val.split("\n").length + 1))}
                className="print-hide w-full resize-y rounded-[10px] border border-[var(--t-line)] bg-[var(--t-well)] px-3.5 py-2.5 text-[14px] leading-relaxed text-[var(--t-ink)] focus:border-[var(--t-accent)] focus:bg-[var(--t-paper)] focus:outline-none"
              />
              <div className="print-full-text hidden text-[11pt] leading-relaxed text-black">
                {val}
              </div>
            </div>
          );
        })}
      </div>

      {/* Build Prompt Panel */}
      <div className="br-card no-print p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="br-kicker">Handoff</p>
            <h3 className="mt-1 font-display text-[1.45rem] leading-tight">
              Developer build prompt
            </h3>
            <p className="mt-1 text-[13.5px] text-[var(--t-muted)]">
              Copy a structured prompt enforcing only confirmed scope and marking open items clearly.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setShowPrompt((s) => !s)}
              className="btn-secondary px-3.5 py-2 text-[13px]"
            >
              {showPrompt ? "Hide preview" : "Preview prompt"}
            </button>
            <button
              type="button"
              onClick={() => copyText(devPrompt, "Developer build prompt")}
              className="btn-primary px-3.5 py-2 text-[13px]"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy prompt
            </button>
          </div>
        </div>
        {showPrompt && (
          <pre className="mt-4 max-h-[380px] overflow-auto whitespace-pre-wrap rounded-[10px] border border-[var(--t-line)] bg-[var(--t-well)] p-4 font-mono text-[12.5px] leading-relaxed text-[var(--t-ink)]">
            {devPrompt}
          </pre>
        )}
      </div>
    </section>
  );
}
