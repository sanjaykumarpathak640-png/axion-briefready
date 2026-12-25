"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Edit3,
  Link2,
  MessageSquareText,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import { previewPastedClientReply, type ReplyPreviewResult } from "@/lib/answer-resolution";
import { formatQuestions } from "@/lib/brief-builder";
import { createAnswerLinkUrl } from "@/lib/share-links";
import type { BriefProject, ClarificationQuestion, PriorityLevel } from "@/lib/types";
import { useToast } from "./ToastProvider";

interface Stage2ClarifyProps {
  project: BriefProject;
  onUpdateQuestion: (q: ClarificationQuestion) => void;
  onApplyAnswer: (questionId: string, answer: string, action: "apply" | "reopen") => void;
  onCommitReplyPreview: (preview: ReplyPreviewResult) => void;
  onAddQuestion: (q: Omit<ClarificationQuestion, "id">) => void;
  onDeleteQuestion: (id: string) => void;
}

const PRIORITY_STYLE: Record<PriorityLevel, { bg: string; fg: string }> = {
  high: { bg: "var(--t-conf-bg)", fg: "var(--t-conf)" },
  medium: { bg: "var(--t-vague-bg)", fg: "var(--t-vague)" },
  low: { bg: "var(--t-well)", fg: "var(--t-muted)" },
};

export function Stage2Clarify({
  project,
  onUpdateQuestion,
  onApplyAnswer,
  onCommitReplyPreview,
  onAddQuestion,
  onDeleteQuestion,
}: Stage2ClarifyProps) {
  const { notify } = useToast();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [newQ, setNewQ] = useState("");
  const [newWhy, setNewWhy] = useState("");
  const [newPriority, setNewPriority] = useState<PriorityLevel>("high");
  const [showReplyBox, setShowReplyBox] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [replyPreview, setReplyPreview] = useState<ReplyPreviewResult | null>(null);

  const hasManualBriefEdits = Object.keys(project.briefEdits ?? {}).length > 0;

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      notify(`${label} copied to clipboard.`, "success");
    } catch {
      notify("Clipboard unavailable in this browser context.", "error");
    }
  }

  return (
    <section aria-labelledby="stage-2-title" className="space-y-6">
      <header className="space-y-2">
        <span
          className="inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider"
          style={{
            background: "var(--t-accent-soft)",
            color: "var(--t-accent)",
            borderColor: "color-mix(in srgb, var(--t-accent) 40%, transparent)",
          }}
        >
          STAGE 2
        </span>
        <h2 id="stage-2-title" className="font-display text-[1.9rem] leading-tight sm:text-[2.4rem]">
          Key clarifications needed
        </h2>
        <p className="max-w-[68ch] text-[14.5px] text-[var(--t-muted)]">
          Record clear client answers to automatically update linked requirements, readiness score, pending decisions, and the final brief. Empty, vague, or partial answers stay open and Unclear.
        </p>
      </header>

      {hasManualBriefEdits && (
        <div
          className="flex items-start gap-2.5 rounded-[12px] border px-4 py-3 text-[13px]"
          style={{
            background: "var(--t-vague-bg)",
            borderColor: "var(--t-vague)",
            color: "var(--t-vague)",
          }}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            You have manual edits in Stage 4 (Final brief). Applying client answers updates requirements, score, and unedited sections — your manually edited sections will <strong>not</strong> be overwritten automatically.
          </span>
        </div>
      )}

      {/* Copy formats + add button (mobile tap targets >= 38px) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => copy(formatQuestions(project, "email"), "Email draft")}
            className="btn-primary min-h-[38px] px-3.5 py-2 text-[13px]"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy as email
          </button>
          <button
            type="button"
            onClick={() => copy(formatQuestions(project, "bullets"), "Bulleted questions")}
            className="btn-secondary min-h-[38px] px-3 py-2 text-[13px]"
          >
            Copy bullets
          </button>
          <button
            type="button"
            onClick={() => copy(formatQuestions(project, "markdown"), "Markdown questions")}
            className="btn-secondary min-h-[38px] px-3 py-2 text-[13px]"
          >
            Copy Markdown
          </button>
          <button
            type="button"
            onClick={() => copy(createAnswerLinkUrl(project), "Private client answer link")}
            className="btn-secondary min-h-[38px] px-3 py-2 text-[13px]"
          >
            <Link2 className="h-3.5 w-3.5" />
            Client answer link
          </button>
          <button
            type="button"
            onClick={() => setShowReplyBox((s) => !s)}
            className="btn-secondary min-h-[38px] px-3 py-2 text-[13px]"
          >
            <MessageSquareText className="h-3.5 w-3.5" />
            Paste client reply
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((s) => !s)}
          className="btn-secondary min-h-[38px] px-3 py-2 text-[13px]"
        >
          <Plus className="h-3.5 w-3.5" />
          Add question
        </button>
      </div>

      {showReplyBox && (
        <div className="br-card space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-medium text-[var(--t-ink)]">Reply review — import client answers</h4>
            <button
              type="button"
              onClick={() => {
                setShowReplyBox(false);
                setReplyPreview(null);
              }}
              className="btn-quiet min-h-[38px] px-2.5 py-1 text-[12.5px]"
            >
              Close
            </button>
          </div>
          <p className="text-[13px] text-[var(--t-muted)]">
            Paste structured replies (<code>Q1: … / A: …</code>) or plain sentences, click <strong>Match answers</strong> to preview every change, then click <strong>Apply</strong>. Nothing changes until you apply.
          </p>
          <textarea
            rows={4}
            value={replyText}
            onChange={(e) => {
              setReplyText(e.target.value);
              if (replyPreview) setReplyPreview(null);
            }}
            placeholder={"Q1: Who will own and pay for the domain, hosting, and production environment?\nA: We will own and pay for the domain and hosting on Vercel."}
            className="w-full rounded-lg border border-[var(--t-line)] bg-[var(--t-well)] px-3 py-2 text-[13.5px] focus:border-[var(--t-accent)] focus:outline-none"
          />
          {!replyPreview ? (
            <button
              type="button"
              disabled={!replyText.trim()}
              onClick={() => {
                const preview = previewPastedClientReply(project, replyText);
                if (preview.items.length === 0) {
                  notify("Could not match any open question. Try pasting below the matching question.", "info");
                  return;
                }
                setReplyPreview(preview);
              }}
              className="btn-primary min-h-[40px] px-4 py-2 text-[13px]"
            >
              Match answers
            </button>
          ) : (
            <div className="space-y-3 rounded-[10px] border border-[var(--t-accent)] bg-[var(--t-well)] p-3.5">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--t-accent)]">
                Preview changes ({replyPreview.items.length} matched · nothing saved yet)
              </p>
              <ul className="space-y-2.5">
                {replyPreview.items.map((item) => (
                  <li
                    key={`${item.questionId}-${item.answer.slice(0, 12)}`}
                    className="rounded-lg border border-[var(--t-line)] bg-[var(--t-paper)] p-3 text-[13px]"
                  >
                    <p className="text-[var(--t-muted)]">
                      <strong className="text-[var(--t-ink)]">Question:</strong> {item.questionText}
                    </p>
                    <p className="mt-1 text-[var(--t-ink)]">
                      <strong>Answer:</strong> {item.answer}
                    </p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <strong className="text-[var(--t-ink)]">Will update:</strong>
                      <span className="font-medium">{item.requirementTitle}</span>
                      <span className="font-mono text-[11px] uppercase text-[var(--t-faint)]">
                        {item.previousStatus} →
                      </span>
                      <span
                        className="rounded px-1.5 py-0.5 font-mono text-[10.5px] font-semibold uppercase"
                        style={{
                          background:
                            item.nextStatus === "confirmed" ? "var(--t-ok-bg)" : "var(--t-vague-bg)",
                          color: item.nextStatus === "confirmed" ? "var(--t-ok)" : "var(--t-vague)",
                        }}
                      >
                        {item.nextStatus}
                      </span>
                    </p>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onCommitReplyPreview(replyPreview);
                    setReplyPreview(null);
                    setReplyText("");
                    setShowReplyBox(false);
                  }}
                  className="btn-primary min-h-[40px] px-4 py-2 text-[13px]"
                >
                  Apply
                </button>
                <button
                  type="button"
                  onClick={() => setReplyPreview(null)}
                  className="btn-secondary min-h-[40px] px-4 py-2 text-[13px]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {showAdd && (
        <div className="br-card space-y-3 p-4">
          <input
            value={newQ}
            onChange={(e) => setNewQ(e.target.value)}
            placeholder="Question for the client"
            className="w-full rounded-lg border border-[var(--t-line)] bg-[var(--t-paper)] px-3 py-2 text-[14px]"
          />
          <input
            value={newWhy}
            onChange={(e) => setNewWhy(e.target.value)}
            placeholder="Why this question matters for delivery"
            className="w-full rounded-lg border border-[var(--t-line)] bg-[var(--t-paper)] px-3 py-2 text-[13.5px]"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as PriorityLevel)}
              className="min-h-[38px] rounded-lg border border-[var(--t-line)] bg-[var(--t-paper)] px-3 py-1.5 text-[13px]"
            >
              <option value="high">High priority</option>
              <option value="medium">Medium priority</option>
              <option value="low">Low priority</option>
            </select>
            <div className="flex gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="btn-quiet min-h-[38px] px-3 py-1.5 text-[13px]">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!newQ.trim()) return;
                  onAddQuestion({
                    question: newQ.trim(),
                    whyItMatters: newWhy.trim() || "Clarifies scope before build.",
                    priority: newPriority,
                    status: "open",
                    answer: "",
                  });
                  setNewQ("");
                  setNewWhy("");
                  setShowAdd(false);
                }}
                className="btn-primary min-h-[38px] px-3.5 py-1.5 text-[13px]"
              >
                Add question
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Terms Guard Card */}
      {project.vagueTerms.length > 0 && (
        <div
          className="rounded-[14px] border p-4 sm:p-5"
          style={{
            background: "var(--t-miss-bg)",
            borderColor: "color-mix(in srgb, var(--t-miss) 45%, transparent)",
          }}
        >
          <h3 className="text-[15.5px] font-semibold" style={{ color: "var(--t-miss)" }}>
            Terms guard — vague wording spotted ({project.vagueTerms.length})
          </h3>
          <p className="mt-1 text-[13.5px] text-[var(--t-muted)]">
            Subjective phrases often trigger rework. Send these quick follow-ups to turn opinions into measurable expectations.
          </p>
          <ul className="mt-4 space-y-3">
            {project.vagueTerms.map((vt) => (
              <li
                key={vt.id}
                className="break-words border-t border-[var(--t-line)] pt-3 first:border-t-0 first:pt-0"
              >
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-[14px]">
                  <strong className="font-semibold text-[var(--t-ink)]">{vt.term}</strong>
                  <span className="font-display italic" style={{ color: "var(--t-vague)" }}>
                    “{vt.quote}”
                  </span>
                </div>
                <p className="mt-1 text-[13px] text-[var(--t-muted)]">{vt.whyRisky}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] text-[var(--t-ink)]">
                  <span className="text-[var(--t-muted)]">Suggested reply:</span>
                  <span className="min-w-0 break-words">{vt.suggestedReply}</span>
                  <button
                    type="button"
                    onClick={() => copy(vt.suggestedReply, "Suggested reply")}
                    className="btn-secondary min-h-[34px] px-2.5 py-1 text-[12px]"
                  >
                    <Copy className="h-3 w-3" />
                    Copy
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Prioritized Questions List */}
      <div className="space-y-3">
        {project.questions.map((q) => {
          const pStyle = PRIORITY_STYLE[q.priority];
          const isEditing = editingId === q.id;
          const resolved = q.status === "resolved";

          return (
            <article
              key={q.id}
              className="br-card min-w-0 p-4 sm:p-5"
              style={{ opacity: resolved ? 0.85 : 1 }}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span
                    className="rounded px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider"
                    style={{ background: pStyle.bg, color: pStyle.fg }}
                  >
                    {q.priority}
                  </span>
                  <span
                    className="rounded px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider"
                    style={{
                      background: resolved ? "var(--t-ok-bg)" : "var(--t-well)",
                      color: resolved ? "var(--t-ok)" : "var(--t-muted)",
                    }}
                  >
                    {resolved ? "Resolved" : "Open"}
                  </span>
                  {q.relatedRequirementTitle && (
                    <span className="break-words text-[12px] text-[var(--t-faint)]">
                      Relates to: {q.relatedRequirementTitle}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => copy(q.question, "Question")}
                    className="btn-quiet min-h-[36px] min-w-[36px] p-1.5"
                    aria-label="Copy question"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(q.id);
                      setEditText(q.question);
                    }}
                    className="btn-quiet min-h-[36px] min-w-[36px] p-1.5"
                    aria-label="Edit question"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onApplyAnswer(q.id, q.answer, resolved ? "reopen" : "apply")
                    }
                    className="btn-secondary ml-0.5 min-h-[36px] px-3 py-1 text-[12.5px]"
                  >
                    {resolved ? (
                      <>
                        <RotateCcw className="h-3 w-3" /> Reopen
                      </>
                    ) : (
                      <>
                        <Check className="h-3 w-3" /> Resolve
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteQuestion(q.id)}
                    className="btn-quiet min-h-[36px] min-w-[36px] p-1.5 hover:!text-[var(--t-conf)]"
                    aria-label="Delete question"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {isEditing ? (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    className="flex-1 rounded-lg border border-[var(--t-line)] bg-[var(--t-paper)] px-3 py-2 text-[14px]"
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateQuestion({ ...q, question: editText.trim() || q.question });
                        setEditingId(null);
                      }}
                      className="btn-primary min-h-[38px] px-3 py-1.5 text-[12.5px]"
                    >
                      <Save className="h-3.5 w-3.5" /> Save
                    </button>
                    <button type="button" onClick={() => setEditingId(null)} className="btn-quiet min-h-[38px] px-2.5 py-1.5 text-[12.5px]">
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <p className="mt-2.5 break-words text-[15.5px] font-medium text-[var(--t-ink)]">{q.question}</p>
              )}

              <p className="mt-1 break-words text-[13px] text-[var(--t-muted)]">
                <strong className="font-medium">Why it matters:</strong> {q.whyItMatters}
              </p>

              <div className="mt-3">
                <label className="block text-[12px] text-[var(--t-faint)]">
                  Client answer (click Apply / Resolve to update requirements, score &amp; brief)
                  <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={q.answer}
                      onChange={(e) => onUpdateQuestion({ ...q, answer: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && q.answer.trim()) {
                          e.preventDefault();
                          onApplyAnswer(q.id, q.answer, "apply");
                        }
                      }}
                      placeholder="Type client’s reply here…"
                      className="min-h-[38px] min-w-0 flex-1 rounded-lg border border-[var(--t-line)] bg-[var(--t-well)] px-3 py-1.5 text-[13.5px] text-[var(--t-ink)] placeholder:text-[var(--t-faint)] focus:border-[var(--t-accent)] focus:outline-none"
                    />
                    {!resolved && (
                      <button
                        type="button"
                        onClick={() => onApplyAnswer(q.id, q.answer, "apply")}
                        className="btn-secondary min-h-[38px] shrink-0 px-3.5 py-1.5 text-[12.5px]"
                      >
                        Apply answer
                      </button>
                    )}
                  </div>
                </label>
                {q.answerFeedback && (
                  <p
                    className="mt-1.5 text-[12px] font-medium"
                    style={{
                      color:
                        q.answerQuality === "clear"
                          ? "var(--t-ok)"
                          : q.answerQuality === "partial" || q.answerQuality === "vague"
                          ? "var(--t-vague)"
                          : "var(--t-muted)",
                    }}
                  >
                    {q.answerFeedback}
                  </p>
                )}
              </div>
            </article>
          );
        })}

        {project.questions.length === 0 && (
          <div className="br-card p-6 text-center text-[14px] text-[var(--t-muted)]">
            No open clarification questions! Add one manually if you want to check something else with the client.
          </div>
        )}
      </div>
    </section>
  );
}
