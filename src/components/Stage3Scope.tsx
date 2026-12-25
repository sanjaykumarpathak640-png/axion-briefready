"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { BriefProject, ChecklistItem, RequirementItem } from "@/lib/types";

interface Stage3ScopeProps {
  project: BriefProject;
  onUpdateChecklist: (items: ChecklistItem[]) => void;
  onPromoteIdea: (req: RequirementItem, promote: boolean) => void;
  onConfirmDateCue: (id: string, confirmed: boolean) => void;
}

export function Stage3Scope({
  project,
  onUpdateChecklist,
  onPromoteIdea,
  onConfirmDateCue,
}: Stage3ScopeProps) {
  const [newDesc, setNewDesc] = useState("");
  const [newCrit, setNewCrit] = useState("");

  const optionalIdeas = project.requirements.filter((r) => r.isOptionalIdea);
  const completedCount = project.checklist.filter((c) => c.completed).length;
  const verifiedCount = project.checklist.filter((c) => c.criterionVerified).length;
  const pct = project.checklist.length
    ? Math.round((completedCount / project.checklist.length) * 100)
    : 0;

  function addDeliverable() {
    if (!newDesc.trim()) return;
    onUpdateChecklist([
      ...project.checklist,
      {
        id: `chk-${Date.now()}`,
        description: newDesc.trim(),
        acceptanceCriterion: newCrit.trim() || "TO BE CONFIRMED",
        completed: false,
        criterionVerified: false,
      },
    ]);
    setNewDesc("");
    setNewCrit("");
  }

  function updateItem(id: string, patch: Partial<ChecklistItem>) {
    onUpdateChecklist(
      project.checklist.map((item) => {
        if (item.id !== id) return item;
        const next = { ...item, ...patch, lastEditedAt: new Date().toISOString() };
        // Critical rule: editing an already verified criterion MUST invalidate its previous verification!
        if (
          typeof patch.acceptanceCriterion === "string" &&
          item.criterionVerified &&
          patch.acceptanceCriterion !== item.verifiedAgainstText
        ) {
          next.criterionVerified = false;
          next.verifiedAgainstText = undefined;
        }
        return next;
      })
    );
  }

  function moveItem(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= project.checklist.length) return;
    const copy = [...project.checklist];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onUpdateChecklist(copy);
  }

  return (
    <section aria-labelledby="stage-3-title" className="space-y-6">
      <header className="space-y-2">
        <span
          className="inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider"
          style={{
            background: "var(--t-accent-soft)",
            color: "var(--t-accent)",
            borderColor: "color-mix(in srgb, var(--t-accent) 40%, transparent)",
          }}
        >
          STAGE 3
        </span>
        <h2 id="stage-3-title" className="font-display text-[2rem] leading-tight sm:text-[2.4rem]">
          Proposed scope &amp; optional ideas
        </h2>
        <p className="max-w-[68ch] text-[14.5px] text-[var(--t-muted)]">
          Manage your deliverables checklist, verify acceptance criteria, and keep speculative ideas separate from committed scope. Editing a verified criterion automatically invalidates its verification.
        </p>
      </header>

      {/* Deliverables & Acceptance Checklist */}
      <div className="br-card p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="br-kicker">Editable checklist</p>
            <h3 className="mt-1 font-display text-[1.55rem] leading-tight">
              Deliverables &amp; acceptance criteria
            </h3>
          </div>
          <div className="text-right font-mono text-[12px] text-[var(--t-muted)]">
            {completedCount}/{project.checklist.length} completed ({pct}%) · {verifiedCount} verified
          </div>
        </div>

        <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--t-band)]">
          <div
            className="h-full rounded-full transition-[width] duration-300"
            style={{ width: `${pct}%`, background: "var(--t-ok)" }}
          />
        </div>

        <ul className="mt-5 space-y-3">
          {project.checklist.map((item, idx) => (
            <li
              key={item.id}
              className="rounded-[12px] border border-[var(--t-line)] bg-[var(--t-well)] p-4"
            >
              <div className="flex flex-wrap items-start gap-3">
                <input
                  type="checkbox"
                  checked={item.completed}
                  onChange={(e) => updateItem(item.id, { completed: e.target.checked })}
                  className="mt-1 h-4.5 w-4.5 accent-[var(--t-ok)]"
                  aria-label={`Mark "${item.description}" completed`}
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <input
                    value={item.description}
                    onChange={(e) => updateItem(item.id, { description: e.target.value })}
                    className={`w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-[15px] font-medium text-[var(--t-ink)] focus:border-[var(--t-accent)] focus:bg-[var(--t-paper)] focus:outline-none ${
                      item.completed ? "line-through opacity-70" : ""
                    }`}
                  />
                  <div>
                    <label className="text-[11.5px] font-mono uppercase tracking-wider text-[var(--t-faint)]">
                      Acceptance criterion
                    </label>
                    <input
                      value={item.acceptanceCriterion}
                      onChange={(e) =>
                        updateItem(item.id, { acceptanceCriterion: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-[var(--t-line)] bg-[var(--t-paper)] px-3 py-1.5 text-[13.5px] text-[var(--t-ink)] focus:border-[var(--t-accent)] focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateItem(item.id, {
                          criterionVerified: !item.criterionVerified,
                          verifiedAgainstText: !item.criterionVerified
                            ? item.acceptanceCriterion
                            : undefined,
                        })
                      }
                      className="btn-secondary px-2.5 py-1 text-[12px]"
                      style={
                        item.criterionVerified
                          ? {
                              background: "var(--t-ok-bg)",
                              borderColor: "var(--t-ok)",
                              color: "var(--t-ok)",
                            }
                          : undefined
                      }
                    >
                      {item.criterionVerified ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Criterion verified
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Verify criterion
                        </>
                      )}
                    </button>
                    {!item.criterionVerified && item.lastEditedAt && (
                      <span className="inline-flex items-center gap-1 text-[11.5px]" style={{ color: "var(--t-vague)" }}>
                        <AlertTriangle className="h-3 w-3" />
                        Re-verify after editing
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, -1)}
                    className="btn-quiet p-1.5"
                    aria-label="Move up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === project.checklist.length - 1}
                    onClick={() => moveItem(idx, 1)}
                    className="btn-quiet p-1.5"
                    aria-label="Move down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateChecklist(project.checklist.filter((c) => c.id !== item.id))
                    }
                    className="btn-quiet p-1.5 hover:!text-[var(--t-conf)]"
                    aria-label="Delete deliverable"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>

        {/* Add deliverable */}
        <div className="mt-4 grid gap-2 border-t border-[var(--t-line)] pt-4 sm:grid-cols-[1fr_1fr_auto]">
          <input
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="New deliverable description"
            className="rounded-lg border border-[var(--t-line)] bg-[var(--t-paper)] px-3 py-2 text-[13.5px]"
          />
          <input
            value={newCrit}
            onChange={(e) => setNewCrit(e.target.value)}
            placeholder="Acceptance criterion (or leave blank for TBC)"
            className="rounded-lg border border-[var(--t-line)] bg-[var(--t-paper)] px-3 py-2 text-[13.5px]"
          />
          <button type="button" onClick={addDeliverable} className="btn-primary px-4 py-2 text-[13px]">
            <Plus className="h-3.5 w-3.5" />
            Add item
          </button>
        </div>
      </div>

      {/* Optional Ideas vs Core Scope */}
      {optionalIdeas.length > 0 && (
        <div className="br-card p-5 sm:p-6">
          <p className="br-kicker">Scope boundary</p>
          <h3 className="mt-1 flex items-center gap-2 font-display text-[1.45rem]">
            <Sparkles className="h-4.5 w-4.5" style={{ color: "var(--t-accent)" }} />
            Optional ideas (separate from scope)
          </h3>
          <p className="mt-1 text-[13.5px] text-[var(--t-muted)]">
            These came from tentative wording like “maybe” or “if possible”. They do not affect readiness until you promote them into committed scope.
          </p>
          <div className="mt-4 space-y-2.5">
            {optionalIdeas.map((idea) => (
              <div
                key={idea.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--t-line)] bg-[var(--t-well)] p-3.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-[14.5px] text-[var(--t-ink)]">{idea.title}</p>
                    {idea.excluded && (
                      <span
                        className="rounded-full px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase"
                        style={{ background: "var(--t-miss-bg)", color: "var(--t-miss)" }}
                      >
                        Excluded / Deferred
                      </span>
                    )}
                  </div>
                  {idea.budgetCondition && (
                    <span
                      className="mt-1 inline-block rounded-full border px-2 py-0.5 font-mono text-[10.5px]"
                      style={{
                        background: "var(--t-vague-bg)",
                        color: "var(--t-vague)",
                        borderColor: "color-mix(in srgb, var(--t-vague) 35%, transparent)",
                      }}
                    >
                      {idea.budgetCondition}
                    </span>
                  )}
                  {idea.evidence[0]?.quote && (
                    <p className="mt-1 font-display text-[13.5px] italic text-[var(--t-muted)]">
                      “{idea.evidence[0].quote}”
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onPromoteIdea(idea, !idea.promotedToScope)}
                  className={idea.promotedToScope ? "btn-secondary px-3 py-1.5 text-[12.5px]" : "btn-primary px-3 py-1.5 text-[12.5px]"}
                >
                  {idea.promotedToScope ? "Move back to optional" : "Promote to scope"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Dates to Confirm + Dependencies */}
      <div className="grid gap-5 md:grid-cols-2">
        <div className="br-card p-5">
          <p className="br-kicker flex items-center gap-1.5">
            <CalendarClock className="h-3.5 w-3.5" />
            Dates to confirm
          </p>
          <div className="mt-3 space-y-3">
            {project.dateCues.map((d) => (
              <div key={d.id} className="border-t border-[var(--t-line)] pt-3 first:border-t-0 first:pt-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-display text-[16px] italic">“{d.quote}”</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full border border-[var(--t-line)] bg-[var(--t-paper)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--t-muted)]">
                      {d.dateType === "client_asset_delivery"
                        ? "Client asset delivery"
                        : d.dateType === "approval_date"
                        ? "Approval date"
                        : d.dateType === "meeting_event"
                        ? "Meeting / event"
                        : "Project deadline"}
                    </span>
                    <span
                      className="rounded px-2 py-0.5 font-mono text-[11px]"
                      style={{
                        background: d.confirmed
                          ? "var(--t-ok-bg)"
                          : d.isRisky
                          ? "var(--t-miss-bg)"
                          : "var(--t-accent-soft)",
                        color: d.confirmed
                          ? "var(--t-ok)"
                          : d.isRisky
                          ? "var(--t-miss)"
                          : "var(--t-accent)",
                      }}
                    >
                      {d.confirmed ? "Confirmed" : "To confirm"}
                    </span>
                  </div>
                </div>
                <p className="mt-1 text-[13px] text-[var(--t-muted)]">{d.question}</p>
                <button
                  type="button"
                  onClick={() => onConfirmDateCue(d.id, !d.confirmed)}
                  className="btn-secondary mt-2 px-2.5 py-1 text-[12px]"
                >
                  {d.confirmed ? "Mark unconfirmed" : "Mark date confirmed"}
                </button>
              </div>
            ))}
            {project.dateCues.length === 0 && (
              <p className="text-[13.5px] text-[var(--t-faint)]">No timeline cues detected in the message.</p>
            )}
          </div>
        </div>

        <div className="br-card p-5">
          <p className="br-kicker">Dependencies &amp; risks</p>
          <div className="mt-3 space-y-3">
            {project.dependencies.map((dep) => (
              <div key={dep.id} className="border-t border-[var(--t-line)] pt-3 first:border-t-0 first:pt-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-[14.5px]">{dep.title}</span>
                  <span className="rounded-full border border-[var(--t-line)] px-2 py-0.5 font-mono text-[10.5px] uppercase text-[var(--t-muted)]">
                    {dep.owner} · {dep.status}
                  </span>
                </div>
                <p className="mt-1 text-[13px] text-[var(--t-muted)]">{dep.note}</p>
              </div>
            ))}
            {project.dependencies.length === 0 && (
              <p className="text-[13.5px] text-[var(--t-faint)]">No external dependencies flagged.</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
