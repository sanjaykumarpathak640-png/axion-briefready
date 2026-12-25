"use client";

import { useState } from "react";
import { Lock, ShieldCheck, X } from "lucide-react";

/**
 * In-flow Privacy trigger (rendered inside footer / page flow so it never covers content on mobile or desktop).
 */
export function PrivacyPill({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`no-print inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--t-line)] bg-[var(--t-paper)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--t-ink)] transition-colors hover:border-[var(--t-accent)] ${className}`}
      >
        <Lock className="h-3.5 w-3.5 text-[var(--t-accent)]" />
        Privacy
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Privacy details"
          onClick={(e) => e.target === e.currentTarget && setOpen(false)}
        >
          <div className="br-card plate-in w-full max-w-md p-6">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5" style={{ color: "var(--t-ok)" }} />
                <h2 className="font-display text-[1.5rem] leading-tight">Privacy &amp; data</h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="btn-quiet min-h-[40px] min-w-[40px] p-1"
                aria-label="Close privacy dialog"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <ul className="mt-4 space-y-2.5 text-[14px] leading-relaxed text-[var(--t-muted)]">
              <li>
                <strong className="text-[var(--t-ink)]">Contact details masked first:</strong> Emails, phone numbers, and accidental API keys are replaced with placeholders (
                <code className="rounded bg-[var(--t-well)] px-1 font-mono text-[12px]">[EMAIL_1]</code>,{" "}
                <code className="rounded bg-[var(--t-well)] px-1 font-mono text-[12px]">[PHONE_1]</code>
                ) before reaching any AI model.
              </li>
              <li>
                <strong className="text-[var(--t-ink)]">Local-first workspace:</strong> Saved projects, drafts, and edits live inside your own browser’s{" "}
                <code className="rounded bg-[var(--t-well)] px-1 font-mono text-[12px]">localStorage</code>.
              </li>
              <li>
                <strong className="text-[var(--t-ink)]">Zero fabricated facts:</strong> Every confirmed point must match the client’s exact quote verbatim.
              </li>
            </ul>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="btn-primary mt-5 min-h-[40px] w-full py-2 text-[13.5px]"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
