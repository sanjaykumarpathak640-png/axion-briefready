"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Plus,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { SourceHighlighter } from "./SourceHighlighter";
import type { BriefProject, RequirementItem, RequirementStatus } from "@/lib/types";

interface Stage1UnderstoodProps {
  project: BriefProject;
  onUpdateSource: (newText: string) => void;
  onReanalyze: () => void;
  onUpdateRequirement: (req: RequirementItem) => void;
  onAddRequirement: (title: string, detail: string, status: RequirementStatus, quote: string) => void;
  onDeleteRequirement: (id: string) => void;
  onResolveConflict: (
    id: string,
    payload: {
      resolved: boolean;
      resolutionType?: "option_a" | "option_b" | "custom";
      resolutionDecision?: string;
      decidedBy?: "user" | "client";
    }
  ) => void;
}

const STATUS_META: Record<
  RequirementStatus,
  { label: string; bg: string; fg: string }
> = {
  confirmed: { label: "CONFIRMED", bg: "var(--t-ok-bg)", fg: "var(--t-ok)" },
  unclear: { label: "UNCLEAR", bg: "var(--t-vague-bg)", fg: "var(--t-vague)" },
  missing: { label: "MISSING", bg: "var(--t-miss-bg)", fg: "var(--t-miss)" },
  needs_review: { label: "NEEDS CHECK", bg: "var(--t-rev-bg)", fg: "var(--t-rev)" },
};

export function Stage1Understood({
  project,
  onUpdateSource,
  onReanalyze,
  onUpdateRequirement,
  onAddRequirement,
  onDeleteRequirement,
  onResolveConflict,
}: Stage1UnderstoodProps) {
  const [filter, setFilter] = useState<"all" | RequirementStatus>("all");
  const [activeQuote, setActiveQuote] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDetail, setEditDetail] = useState("");
  const [editQuote, setEditQuote] = useState("");
  const [editStatus, setEditStatus] = useState<RequirementStatus>("unclear");

  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDetail, setNewDetail] = useState("");
  const [newQuote, setNewQuote] = useState("");
  const [newStatus, setNewStatus] = useState<RequirementStatus>("confirmed");

  const [resolvingConflictId, setResolvingConflictId] = useState<string | null>(null);
  const [choiceType, setChoiceType] = useState<"option_a" | "option_b" | "custom">("option_a");
  const [customDecision, setCustomDecision] = useState("");
  const [decidedBy, setDecidedBy] = useState<"user" | "client">("client");

  const filtered = project.requirements.filter((r) => {
    if (filter === "all") return true;
    return r.status === filter;
  });

  function startEdit(r: RequirementItem) {
    setEditingId(r.id);
    setEditTitle(r.title);
    setEditDetail(r.detail);
    setEditQuote(r.evidence[0]?.quote ?? "");
    setEditStatus(r.status);
  }

  function saveEdit(r: RequirementItem) {
    onUpdateRequirement({
      ...r,
      title: editTitle.trim() || r.title,
      detail: editDetail.trim(),
      status: editStatus,
      evidence: editQuote.trim()
        ? [{ id: r.evidence[0]?.id ?? `ev-${Date.now()}`, quote: editQuote.trim(), startIndex: -1, endIndex: -1, verified: false }]
        : [],
      lastEditedAt: new Date().toISOString(),
    });
    setEditingId(null);
  }

  const brokenCount = project.readiness.brokenQuoteCount;

  return (
    <section aria-labelledby="stage-1-title" className="space-y-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider"
            style={{ background: "var(--t-accent-soft)", color: "var(--t-accent)", borderColor: "color-mix(in srgb, var(--t-accent) 40%, transparent)" }}>
            STAGE 1
          </span>
          <span className="rounded-full border border-[var(--t-line)] px-2.5 py-0.5 text-[12px] text-[var(--t-muted)]">
            Project type: {project.meta.lensLabel}
            {project.meta.lensDetectedBy === "auto" ? " (detected automatically)" : ""}
          </span>
          <span className="rounded-full border border-[var(--t-line)] px-2.5 py-0.5 font-mono text-[11.5px] text-[var(--t-muted)]">
            {project.meta.engine === "gemini" ? `Gemini (${project.meta.model})` : "Local Analyzer"}
          </span>
        </div>
        <h2 id="stage-1-title" className="font-display text-[2rem] leading-tight sm:text-[2.4rem]">
          What we understood
        </h2>
        <p className="max-w-[68ch] text-[14.5px] text-[var(--t-muted)]">
          {project.meta.engine !== "gemini" &&
          (!project.meta.engineNote ||
            /GEMINI_API_KEY|\.env\.local/i.test(project.meta.engineNote))
            ? "Analyzed with BriefReady's rule-based engine. Every quote is checked word for word against the client's message."
            : project.meta.engineNote}
        </p>
      </header>

      {/* Evidence Health Banner */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-[13.5px]"
        style={{
          background: brokenCount > 0 ? "var(--t-conf-bg)" : "var(--t-ok-bg)",
          borderColor: brokenCount > 0 ? "var(--t-conf)" : "var(--t-ok)",
          color: brokenCount > 0 ? "var(--t-conf)" : "var(--t-ok)",
        }}
      >
        <div className="flex items-center gap-2 font-medium">
          {brokenCount > 0 ? (
            <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
          ) : (
            <ShieldCheck className="h-4.5 w-4.5 shrink-0" />
          )}
          {brokenCount > 0
            ? `${brokenCount} quotation(s) failed verbatim check and were flagged or downgraded to Needs check.`
            : `All ${project.readiness.verifiedQuoteCount} quoted claim(s) verified verbatim against the source message.`}
        </div>
        <span className="font-mono text-[12px] opacity-90">
          {project.readiness.confirmedCount} confirmed · {project.readiness.unclearCount} unclear · {project.readiness.missingCount} missing · {project.readiness.needsReviewCount} needs check
          {(project.readiness.optionalIdeaCount ?? 0) > 0
            ? ` · ${project.readiness.optionalIdeaCount} optional`
            : ""}
          {(project.readiness.excludedCount ?? 0) > 0
            ? ` · ${project.readiness.excludedCount} excluded`
            : ""}
        </span>
      </div>

      {/* Prompt Injection Guard Notice */}
      {project.suspiciousInstructions.length > 0 && (
        <div
          className="rounded-[12px] border px-4 py-3 text-[13.5px]"
          style={{ background: "var(--t-conf-bg)", borderColor: "var(--t-conf)" }}
        >
          <p className="flex items-center gap-2 font-semibold" style={{ color: "var(--t-conf)" }}>
            <ShieldAlert className="h-4 w-4" />
            Instructions aimed at the AI were ignored
          </p>
          <ul className="mt-1.5 space-y-1 text-[13px] text-[var(--t-ink)]">
            {project.suspiciousInstructions.map((s) => (
              <li key={s.id}>
                <span className="italic">“{s.quote}”</span> — {s.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Split Pane: Source Highlighter + Extracted Requirements */}
      <div className="grid items-start gap-6 lg:grid-cols-[0.95fr_1.15fr]">
        <SourceHighlighter
          project={project}
          activeQuote={activeQuote}
          onSelectQuote={setActiveQuote}
          onUpdateSource={onUpdateSource}
          onReanalyze={onReanalyze}
        />

        <div className="space-y-4">
          {/* Filter bar + add */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(["all", "confirmed", "unclear", "missing", "needs_review"] as const).map((k) => {
                const count =
                  k === "all"
                    ? project.requirements.length
                    : project.requirements.filter((r) => r.status === k).length;
                const active = filter === k;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFilter(k)}
                    className={`rounded-full border px-3 py-1 text-[12.5px] font-medium transition-colors ${
                      active
                        ? "border-[var(--t-ink)] bg-[var(--t-ink)] text-[var(--t-bg)]"
                        : "border-[var(--t-line)] bg-[var(--t-paper)] text-[var(--t-muted)] hover:border-[var(--t-accent)]"
                    }`}
                  >
                    {k === "all" ? "All" : STATUS_META[k].label} ({count})
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowAdd((s) => !s)}
              className="btn-secondary px-3 py-1 text-[12.5px]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add requirement
            </button>
          </div>

          {showAdd && (
            <div className="br-card space-y-3 p-4">
              <div className="flex items-center justify-between">
                <h4 className="font-medium text-[var(--t-ink)]">Add requirement</h4>
                <button type="button" onClick={() => setShowAdd(false)} className="text-[var(--t-faint)] hover:text-[var(--t-ink)]">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Requirement title"
                className="w-full rounded-lg border border-[var(--t-line)] bg-[var(--t-paper)] px-3 py-2 text-[14px]"
              />
              <textarea
                value={newDetail}
                onChange={(e) => setNewDetail(e.target.value)}
                placeholder="Details or context"
                rows={2}
                className="w-full rounded-lg border border-[var(--t-line)] bg-[var(--t-paper)] px-3 py-2 text-[13.5px]"
              />
              <textarea
                value={newQuote}
                onChange={(e) => setNewQuote(e.target.value)}
                placeholder="Exact source quotation from client message (required for CONFIRMED)"
                rows={2}
                className="w-full rounded-lg border border-[var(--t-line)] bg-[var(--t-paper)] px-3 py-2 text-[13.5px]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as RequirementStatus)}
                  className="rounded-lg border border-[var(--t-line)] bg-[var(--t-paper)] px-3 py-1.5 text-[13px]"
                >
                  <option value="confirmed">CONFIRMED</option>
                  <option value="unclear">UNCLEAR</option>
                  <option value="missing">MISSING</option>
                  <option value="needs_review">NEEDS CHECK</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (!newTitle.trim()) return;
                    onAddRequirement(newTitle.trim(), newDetail.trim(), newStatus, newQuote.trim());
                    setNewTitle("");
                    setNewDetail("");
                    setNewQuote("");
                    setShowAdd(false);
                  }}
                  className="btn-primary px-3.5 py-1.5 text-[13px]"
                >
                  Add &amp; verify
                </button>
              </div>
            </div>
          )}

          {/* Requirement Cards */}
          <div className="space-y-3">
            {filtered.map((req) => {
              const meta = STATUS_META[req.status];
              const isEditing = editingId === req.id;
              const quote = req.evidence[0];

              return (
                <article
                  key={req.id}
                  onMouseEnter={() => quote?.verified && setActiveQuote(quote.quote)}
                  onMouseLeave={() => setActiveQuote(null)}
                  className="br-card p-4 transition-colors hover:border-[var(--t-accent)]"
                >
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <input
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full rounded-lg border border-[var(--t-line)] bg-[var(--t-paper)] px-3 py-1.5 text-[14px] font-medium"
                      />
                      <textarea
                        value={editDetail}
                        onChange={(e) => setEditDetail(e.target.value)}
                        rows={2}
                        className="w-full rounded-lg border border-[var(--t-line)] bg-[var(--t-paper)] px-3 py-1.5 text-[13.5px]"
                      />
                      <label className="block text-[12px] text-[var(--t-muted)]">
                        Supporting quotation (checked verbatim on save):
                        <textarea
                          value={editQuote}
                          onChange={(e) => setEditQuote(e.target.value)}
                          rows={2}
                          className="mt-1 w-full rounded-lg border border-[var(--t-line)] bg-[var(--t-paper)] px-3 py-1.5 text-[13px]"
                        />
                      </label>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <select
                          value={editStatus}
                          onChange={(e) => setEditStatus(e.target.value as RequirementStatus)}
                          className="rounded-lg border border-[var(--t-line)] bg-[var(--t-paper)] px-2.5 py-1.5 text-[13px]"
                        >
                          <option value="confirmed">CONFIRMED</option>
                          <option value="unclear">UNCLEAR</option>
                          <option value="missing">MISSING</option>
                          <option value="needs_review">NEEDS CHECK</option>
                        </select>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => setEditingId(null)} className="btn-quiet px-3 py-1 text-[13px]">
                            Cancel
                          </button>
                          <button type="button" onClick={() => saveEdit(req)} className="btn-primary px-3 py-1 text-[13px]">
                            <Save className="h-3.5 w-3.5" />
                            Save &amp; verify
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="rounded px-2 py-0.5 font-mono text-[10.5px] font-semibold tracking-wider"
                            style={{ background: meta.bg, color: meta.fg }}
                          >
                            {meta.label}
                          </span>
                          <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--t-faint)]">
                            {req.category.replace("_", " ")}
                          </span>
                          {req.excluded && (
                            <span
                              className="rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase"
                              style={{
                                background: "var(--t-miss-bg)",
                                color: "var(--t-miss)",
                                borderColor: "var(--t-miss)",
                              }}
                            >
                              Excluded / Deferred
                            </span>
                          )}
                          {req.isOptionalIdea && !req.promotedToScope && !req.excluded && (
                            <span className="rounded-full border border-[var(--t-line)] px-2 py-0.5 text-[11px] text-[var(--t-muted)]">
                              Optional idea
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEdit(req)}
                            aria-label="Edit requirement"
                            className="btn-quiet p-1.5"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRequirement(req.id)}
                            aria-label="Delete requirement"
                            className="btn-quiet p-1.5 hover:!text-[var(--t-conf)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <h4 className="mt-2 font-medium text-[15px] text-[var(--t-ink)]">
                        {req.title}
                      </h4>
                      {req.detail && req.detail !== req.evidence[0]?.quote && (
                        <p className="mt-1 text-[13.5px] text-[var(--t-muted)]">{req.detail}</p>
                      )}

                      {req.decision ? (
                        <div className="mt-2.5 rounded-lg border px-3 py-2" style={{ borderColor: "var(--t-accent)", background: "var(--t-accent-soft)" }}>
                          <p className="font-mono text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: "var(--t-accent)" }}>
                            {req.decision.decidedBy} decision · not a verbatim quote from the original message
                          </p>
                          <p className="mt-1 text-[13.5px] font-medium text-[var(--t-ink)]">
                            {req.decision.text}
                          </p>
                        </div>
                      ) : quote ? (
                        <div className="mt-2.5 rounded-lg border border-[var(--t-line)] bg-[var(--t-well)] px-3 py-2">
                          <p className="font-display text-[14.5px] italic text-[var(--t-ink)]">
                            “{quote.quote}”
                          </p>
                          <p
                            className="mt-1 flex items-center gap-1.5 font-mono text-[11px]"
                            style={{ color: quote.verified ? "var(--t-ok)" : "var(--t-conf)" }}
                          >
                            {quote.verified ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : (
                              <AlertTriangle className="h-3.5 w-3.5" />
                            )}
                            {quote.verified
                              ? `Verified verbatim${quote.note ? ` (${quote.note})` : ""}`
                              : quote.note || "Unverified quote — does not match source text"}
                          </p>
                        </div>
                      ) : (
                        <p className="mt-2 text-[12px] text-[var(--t-faint)]">
                          {req.verificationReason || "No quotation attached."}
                        </p>
                      )}

                      {req.verificationReason === "Conflicts with another statement" && (
                        <p className="mt-2 font-mono text-[11.5px]" style={{ color: "var(--t-conf)" }}>
                          Conflicts with another statement — resolve the open conflict below before adding to confirmed scope.
                        </p>
                      )}

                      {req.clarificationNeeded && req.status !== "confirmed" && (
                        <p className="mt-2 border-l-2 pl-2.5 text-[13px] text-[var(--t-muted)]" style={{ borderColor: "var(--t-vague)" }}>
                          <strong className="font-medium text-[var(--t-ink)]">To clarify:</strong>{" "}
                          {req.clarificationNeeded}
                        </p>
                      )}
                    </>
                  )}
                </article>
              );
            })}
            {filtered.length === 0 && (
              <div className="br-card p-6 text-center text-[14px] text-[var(--t-muted)]">
                No requirements match this filter.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SCOPE CONFLICTS */}
      {project.conflicts.length > 0 && (
        <div className="space-y-3 pt-2">
          <p className="br-kicker">Scope intelligence</p>
          <h3 className="font-display text-[1.6rem] leading-tight">
            Conflicts detected ({project.conflicts.filter((c) => !c.resolved).length} open)
          </h3>
          <div className="grid gap-4 md:grid-cols-2">
            {project.conflicts.map((conf) => (
              <div
                key={conf.id}
                className="br-card p-5"
                style={{
                  borderColor: conf.resolved ? "var(--t-ok)" : "var(--t-conf)",
                  opacity: conf.resolved ? 0.85 : 1,
                }}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span
                      className="rounded px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase"
                      style={{
                        background: conf.resolved ? "var(--t-ok-bg)" : "var(--t-conf-bg)",
                        color: conf.resolved ? "var(--t-ok)" : "var(--t-conf)",
                      }}
                    >
                      {conf.resolved ? "Resolved" : "Open conflict"}
                    </span>
                    <h4 className="mt-1.5 font-display text-[1.25rem]">{conf.title}</h4>
                  </div>
                  {conf.resolved ? (
                    <button
                      type="button"
                      onClick={() => onResolveConflict(conf.id, { resolved: false })}
                      className="btn-secondary px-3 py-1 text-[12.5px]"
                    >
                      Reopen
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setResolvingConflictId(resolvingConflictId === conf.id ? null : conf.id);
                        setChoiceType("option_a");
                        setCustomDecision("");
                        setDecidedBy("client");
                      }}
                      className="btn-primary px-3 py-1 text-[12.5px]"
                    >
                      Resolve conflict
                    </button>
                  )}
                </div>

                <p className="mt-2 text-[13.5px] text-[var(--t-muted)]">{conf.reason}</p>

                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg border border-[var(--t-line)] bg-[var(--t-well)] p-2.5">
                    <span className="font-mono text-[10.5px] uppercase text-[var(--t-faint)]">
                      {conf.statementA.label}
                    </span>
                    <p className="mt-1 font-display text-[13.5px] italic">“{conf.statementA.quote}”</p>
                  </div>
                  <div className="rounded-lg border border-[var(--t-line)] bg-[var(--t-well)] p-2.5">
                    <span className="font-mono text-[10.5px] uppercase text-[var(--t-faint)]">
                      {conf.statementB.label}
                    </span>
                    <p className="mt-1 font-display text-[13.5px] italic">“{conf.statementB.quote}”</p>
                  </div>
                </div>

                {conf.resolved && conf.resolutionDecision && (
                  <div
                    className="mt-3 rounded-lg border px-3 py-2 text-[13px]"
                    style={{ borderColor: "var(--t-ok)", background: "var(--t-ok-bg)" }}
                  >
                    <p className="font-mono text-[10.5px] font-semibold uppercase" style={{ color: "var(--t-ok)" }}>
                      {conf.decidedBy ?? "client"} decision (not a verbatim quote)
                    </p>
                    <p className="mt-0.5 font-medium text-[var(--t-ink)]">{conf.resolutionDecision}</p>
                  </div>
                )}

                {resolvingConflictId === conf.id && !conf.resolved && (
                  <div className="mt-3 space-y-2.5 rounded-lg border border-[var(--t-accent)] bg-[var(--t-paper)] p-3.5 text-[13px]">
                    <p className="font-semibold text-[var(--t-ink)]">
                      Choose the final decision (required to resolve):
                    </p>
                    {conf.interpretations[0] && (
                      <label className="flex cursor-pointer items-start gap-2">
                        <input
                          type="radio"
                          name={`res-${conf.id}`}
                          checked={choiceType === "option_a"}
                          onChange={() => setChoiceType("option_a")}
                          className="mt-1"
                        />
                        <span>{conf.interpretations[0]}</span>
                      </label>
                    )}
                    {conf.interpretations[1] && (
                      <label className="flex cursor-pointer items-start gap-2">
                        <input
                          type="radio"
                          name={`res-${conf.id}`}
                          checked={choiceType === "option_b"}
                          onChange={() => setChoiceType("option_b")}
                          className="mt-1"
                        />
                        <span>{conf.interpretations[1]}</span>
                      </label>
                    )}
                    <label className="flex cursor-pointer items-start gap-2">
                      <input
                        type="radio"
                        name={`res-${conf.id}`}
                        checked={choiceType === "custom"}
                        onChange={() => setChoiceType("custom")}
                        className="mt-1"
                      />
                      <span className="flex-1">
                        Type final decision:
                        {choiceType === "custom" && (
                          <input
                            type="text"
                            value={customDecision}
                            onChange={(e) => setCustomDecision(e.target.value)}
                            placeholder="e.g., Strict $12,000 cap; SSO deferred to Phase 2"
                            className="mt-1.5 w-full rounded border border-[var(--t-line)] bg-[var(--t-well)] px-2.5 py-1.5 text-[13px]"
                          />
                        )}
                      </span>
                    </label>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <select
                        value={decidedBy}
                        onChange={(e) => setDecidedBy(e.target.value as "user" | "client")}
                        className="rounded border border-[var(--t-line)] bg-[var(--t-well)] px-2 py-1 text-[12px]"
                      >
                        <option value="client">Client decision</option>
                        <option value="user">User decision</option>
                      </select>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setResolvingConflictId(null)}
                          className="btn-quiet px-2.5 py-1 text-[12.5px]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={choiceType === "custom" && customDecision.trim().length < 4}
                          onClick={() => {
                            const decisionText =
                              choiceType === "option_a"
                                ? conf.interpretations[0] || conf.statementA.label
                                : choiceType === "option_b"
                                ? conf.interpretations[1] || conf.statementB.label
                                : customDecision.trim();
                            if (!decisionText) return;
                            onResolveConflict(conf.id, {
                              resolved: true,
                              resolutionType: choiceType,
                              resolutionDecision: decisionText,
                              decidedBy,
                            });
                            setResolvingConflictId(null);
                          }}
                          className="btn-primary px-3 py-1 text-[12.5px]"
                        >
                          Save decision
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {!conf.resolved && resolvingConflictId !== conf.id && conf.interpretations.length > 0 && (
                  <ul className="mt-3 space-y-1 text-[13px] text-[var(--t-muted)]">
                    {conf.interpretations.map((opt, idx) => (
                      <li key={idx}>• Option {idx + 1}: {opt}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ASSUMPTION CONTROL */}
      <div className="br-card p-5 sm:p-6">
        <p className="br-kicker">Assumption control</p>
        <h3 className="mt-1 font-display text-[1.5rem] leading-tight">
          Facts vs unknowns at a glance
        </h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-[var(--t-line)] p-3.5">
            <span className="font-mono text-[11px] font-semibold uppercase" style={{ color: "var(--t-ok)" }}>
              Explicitly requested
            </span>
            <ul className="mt-2 space-y-1 text-[13px] text-[var(--t-ink)]">
              {project.requirements.filter((r) => r.status === "confirmed").slice(0, 6).map((r) => (
                <li key={r.id}>• {r.title}</li>
              ))}
              {project.requirements.filter((r) => r.status === "confirmed").length === 0 && (
                <li className="text-[var(--t-faint)]">None verified yet.</li>
              )}
            </ul>
          </div>

          <div className="rounded-lg border border-[var(--t-line)] p-3.5">
            <span className="font-mono text-[11px] font-semibold uppercase" style={{ color: "var(--t-vague)" }}>
              Remains unclear
            </span>
            <ul className="mt-2 space-y-1 text-[13px] text-[var(--t-ink)]">
              {project.requirements.filter((r) => r.status === "unclear" || r.status === "needs_review").slice(0, 6).map((r) => (
                <li key={r.id}>• {r.title}</li>
              ))}
              {project.requirements.filter((r) => r.status === "unclear" || r.status === "needs_review").length === 0 && (
                <li className="text-[var(--t-faint)]">None.</li>
              )}
            </ul>
          </div>

          <div className="rounded-lg border border-[var(--t-line)] p-3.5">
            <span className="font-mono text-[11px] font-semibold uppercase" style={{ color: "var(--t-miss)" }}>
              Missing info
            </span>
            <ul className="mt-2 space-y-1 text-[13px] text-[var(--t-ink)]">
              {project.requirements.filter((r) => r.status === "missing").slice(0, 6).map((r) => (
                <li key={r.id}>• {r.title}</li>
              ))}
              {project.requirements.filter((r) => r.status === "missing").length === 0 && (
                <li className="text-[var(--t-faint)]">None.</li>
              )}
            </ul>
          </div>

          <div className="rounded-lg border border-[var(--t-line)] p-3.5">
            <span className="font-mono text-[11px] font-semibold uppercase" style={{ color: "var(--t-conf)" }}>
              Undecided
            </span>
            <ul className="mt-2 space-y-1 text-[13px] text-[var(--t-ink)]">
              {project.conflicts.filter((c) => !c.resolved).map((c) => (
                <li key={c.id}>• {c.title}</li>
              ))}
              {project.dateCues.filter((d) => d.isRisky && !d.confirmed).slice(0, 4).map((d) => (
                <li key={d.id}>• Date for “{d.quote}”</li>
              ))}
              {project.conflicts.filter((c) => !c.resolved).length === 0 &&
                project.dateCues.filter((d) => d.isRisky && !d.confirmed).length === 0 && (
                  <li className="text-[var(--t-faint)]">None pending.</li>
                )}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
