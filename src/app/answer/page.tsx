"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Copy } from "lucide-react";
import { Header } from "@/components/Header";
import { useToast } from "@/components/ToastProvider";
import { parseAnswerLinkHash, type SharedAnswerPayload } from "@/lib/share-links";

export default function ClientAnswerPage() {
  const { notify } = useToast();
  const [payload, setPayload] = useState<SharedAnswerPayload | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    setPayload(parseAnswerLinkHash(window.location.hash));
    setChecked(true);
  }, []);

  function qualityHint(text: string): { label: string; color: string } {
    const t = text.trim();
    if (!t) return { label: "Waiting for answer", color: "var(--t-faint)" };
    if (t.length < 10 || /^(yes|no|maybe|soon|tbd|ok|sure)$/i.test(t)) {
      return { label: "Too brief — add a specific date, number, or example", color: "var(--t-vague)" };
    }
    return { label: "Clear answer", color: "var(--t-ok)" };
  }

  async function copyFormattedReply() {
    if (!payload) return;
    const text = payload.questions
      .map((q, i) => `Q${i + 1}: ${q.question}\nA: ${answers[q.id]?.trim() || "(Still to confirm)"}`)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      notify("Answers copied! Send them back to paste into BriefReady Stage 2.", "success");
    } catch {
      notify("Could not copy automatically — please select and copy your answers.", "error");
    }
  }

  return (
    <div className="min-h-screen">
      <Header compact showWorkspaceCta={false} />
      <main className="mx-auto max-w-[780px] px-4 py-10 sm:px-6">
        {!checked ? (
          <p className="py-12 text-center text-[var(--t-muted)]">Loading questions…</p>
        ) : !payload ? (
          <div className="br-card p-8 text-center">
            <h1 className="font-display text-[2rem]">Answer link invalid or empty</h1>
            <p className="mt-2 text-[14.5px] text-[var(--t-muted)]">
              Ask the project team to generate a fresh client answer link from Stage 2.
            </p>
            <Link href="/" className="btn-primary mt-5 px-5 py-2.5 text-[14px] no-underline">
              Go to BriefReady
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            <div>
              <p className="br-kicker">Client clarification form</p>
              <h1 className="mt-1 font-display text-[2.1rem] leading-tight sm:text-[2.6rem]">
                {payload.projectName}
              </h1>
              <p className="mt-2 text-[14.5px] text-[var(--t-muted)]">
                Please reply with specific dates, numbers, or reference links where possible. When done, copy your answers and send them back so the brief stays 100% accurate.
              </p>
            </div>

            <div className="space-y-4">
              {payload.truncated && (
                <div
                  className="rounded-[10px] border px-4 py-2.5 text-[13px]"
                  style={{
                    background: "var(--t-vague-bg)",
                    borderColor: "var(--t-vague)",
                    color: "var(--t-vague)",
                  }}
                >
                  This link includes the top 20 questions to stay within safe URL limits.
                </div>
              )}
              {payload.questions.map((q, i) => {
                const hint = qualityHint(answers[q.id] ?? "");
                return (
                  <article key={q.id} className="br-card p-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[var(--t-accent)]">
                        QUESTION {i + 1}
                      </span>
                      <span className="rounded px-2 py-0.5 font-mono text-[10.5px] uppercase text-[var(--t-muted)]"
                        style={{ background: "var(--t-well)" }}>
                        {q.priority}
                      </span>
                    </div>
                    <h2 className="mt-2 text-[16px] font-medium text-[var(--t-ink)]">
                      {q.question}
                    </h2>
                    <p className="mt-1 text-[13px] text-[var(--t-muted)]">
                      Why it matters: {q.whyItMatters}
                    </p>
                    <textarea
                      rows={2}
                      value={answers[q.id] ?? ""}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      placeholder="Write your answer here…"
                      className="mt-3 w-full rounded-[10px] border border-[var(--t-line)] bg-[var(--t-well)] px-3.5 py-2.5 text-[14px] text-[var(--t-ink)] focus:border-[var(--t-accent)] focus:bg-[var(--t-paper)] focus:outline-none"
                    />
                    <p className="mt-1.5 flex items-center gap-1.5 text-[12px]" style={{ color: hint.color }}>
                      {hint.label === "Clear answer" && <CheckCircle2 className="h-3.5 w-3.5" />}
                      {hint.label}
                    </p>
                  </article>
                );
              })}
            </div>

            <div className="br-card flex flex-wrap items-center justify-between gap-3 p-5">
              <p className="text-[13.5px] text-[var(--t-muted)]">
                Finished answering? Copy your reply and paste it into email/WhatsApp (or Stage 2 Reply Review).
              </p>
              <button type="button" onClick={copyFormattedReply} className="btn-primary px-5 py-2.5 text-[14px]">
                <Copy className="h-4 w-4" />
                Copy answers
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
