"use client";

import { useMemo, useState } from "react";
import { Edit3, Eye, EyeOff, RotateCcw, Save } from "lucide-react";
import type { BriefProject } from "@/lib/types";

interface SourceHighlighterProps {
  project: BriefProject;
  activeQuote: string | null;
  onSelectQuote?: (quote: string) => void;
  onUpdateSource: (newText: string) => void;
  onReanalyze?: () => void;
}

interface Segment {
  text: string;
  kind?: "confirmed" | "unclear" | "needs_review" | "conflict" | "suspicious";
  label?: string;
  isActive?: boolean;
}

export function SourceHighlighter({
  project,
  activeQuote,
  onSelectQuote,
  onUpdateSource,
  onReanalyze,
}: SourceHighlighterProps) {
  const [showMasked, setShowMasked] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(project.sourceText);

  const displaySource = showMasked ? project.maskedText : project.sourceText;

  const segments = useMemo<Segment[]>(() => {
    const spans: Array<{
      start: number;
      end: number;
      kind: NonNullable<Segment["kind"]>;
      label: string;
      quote: string;
    }> = [];

    for (const inj of project.suspiciousInstructions) {
      const idx = displaySource.indexOf(inj.quote);
      if (idx !== -1) {
        spans.push({
          start: idx,
          end: idx + inj.quote.length,
          kind: "suspicious",
          label: "Prompt injection ignored",
          quote: inj.quote,
        });
      }
    }

    for (const conf of project.conflicts) {
      if (conf.resolved) continue;
      for (const s of [conf.statementA, conf.statementB]) {
        const q = s.quote.trim();
        if (!q) continue;
        const idx = displaySource.indexOf(q);
        if (idx !== -1) {
          spans.push({
            start: idx,
            end: idx + q.length,
            kind: "conflict",
            label: `Conflict: ${conf.title}`,
            quote: q,
          });
        }
      }
    }

    for (const req of project.requirements) {
      if (req.status === "missing") continue;
      for (const ev of req.evidence) {
        if (!ev.verified) continue;
        const q = ev.quote.trim();
        const idx = displaySource.toLowerCase().indexOf(q.toLowerCase());
        if (idx !== -1) {
          spans.push({
            start: idx,
            end: idx + q.length,
            kind: req.status,
            label: req.title,
            quote: q,
          });
        }
      }
    }

    spans.sort((a, b) => a.start - b.start || b.end - a.end);

    const out: Segment[] = [];
    let cursor = 0;
    for (const sp of spans) {
      if (sp.start < cursor) continue;
      if (sp.start > cursor) {
        out.push({ text: displaySource.slice(cursor, sp.start) });
      }
      const chunk = displaySource.slice(sp.start, sp.end);
      const isActive = Boolean(
        activeQuote &&
          chunk.toLowerCase().includes(activeQuote.trim().toLowerCase().slice(0, 32))
      );
      out.push({
        text: chunk,
        kind: sp.kind,
        label: sp.label,
        isActive,
      });
      cursor = sp.end;
    }
    if (cursor < displaySource.length) {
      out.push({ text: displaySource.slice(cursor) });
    }
    return out;
  }, [displaySource, project.requirements, project.conflicts, project.suspiciousInstructions, activeQuote]);

  return (
    <div className="br-card p-5 lg:sticky lg:top-36">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="br-kicker">Source evidence</p>
          <h3 className="font-display text-[1.25rem] leading-tight">
            Original client message
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {project.piiRedactions.length > 0 && (
            <button
              type="button"
              onClick={() => setShowMasked((m) => !m)}
              className="btn-secondary px-2.5 py-1 text-[12px]"
              title="Toggle masked personal details"
            >
              {showMasked ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              {showMasked ? "Show original" : `Masked (${project.piiRedactions.length})`}
            </button>
          )}
          {!editing ? (
            <button
              type="button"
              onClick={() => {
                setDraft(project.sourceText);
                setEditing(true);
              }}
              className="btn-secondary px-2.5 py-1 text-[12px]"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit source
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="btn-quiet px-2.5 py-1 text-[12px]"
            >
              Cancel
            </button>
          )}
        </div>
      </div>

      {/* Legend with color + underline style */}
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 border-y border-[var(--t-line)] py-2 text-[11.5px] text-[var(--t-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="mark-confirmed inline-block h-2.5 w-4 !p-0" />
          Confirmed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="mark-unclear inline-block h-2.5 w-4 !p-0" />
          Unclear
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="mark-needs_review inline-block h-2.5 w-4 !p-0" />
          Needs check
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="mark-conflict inline-block h-2.5 w-4 !p-0" />
          Conflict
        </span>
      </div>

      {editing ? (
        <div className="mt-3 space-y-2.5">
          <p className="text-[12.5px]" style={{ color: "var(--t-vague)" }}>
            Editing the source message immediately re-checks every quotation. Any claim whose quote no longer matches verbatim will be downgraded to Needs check.
          </p>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="br-well min-h-[260px] w-full resize-y p-3.5 text-[14px] leading-relaxed text-[var(--t-ink)] focus:outline-none"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                if (draft.trim().length < 20) return;
                onUpdateSource(draft.trim());
                setEditing(false);
              }}
              className="btn-primary px-3.5 py-1.5 text-[13px]"
            >
              <Save className="h-3.5 w-3.5" />
              Save &amp; re-verify quotes
            </button>
            {onReanalyze && (
              <button
                type="button"
                onClick={() => {
                  onUpdateSource(draft.trim());
                  setEditing(false);
                  onReanalyze();
                }}
                className="btn-secondary px-3.5 py-1.5 text-[13px]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Save &amp; re-run analysis
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-3 max-h-[540px] overflow-y-auto whitespace-pre-wrap rounded-[10px] border border-[var(--t-line)] bg-[var(--t-well)] p-4 text-[14.5px] leading-[1.8] text-[var(--t-ink)]">
          {segments.map((seg, i) =>
            seg.kind ? (
              <span
                key={i}
                title={seg.label}
                onClick={() => onSelectQuote?.(seg.text)}
                className={`mark-${seg.kind} cursor-pointer ${seg.isActive ? "mark-active" : ""}`}
              >
                {seg.text}
              </span>
            ) : (
              <span key={i}>{seg.text}</span>
            )
          )}
        </div>
      )}
    </div>
  );
}
