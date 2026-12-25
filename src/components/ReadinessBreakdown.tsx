"use client";

import { useState } from "react";
import { ArrowRight, ChevronDown, ChevronUp, HelpCircle } from "lucide-react";
import type { ReadinessMetrics } from "@/lib/types";

interface ReadinessBreakdownProps {
  readiness: ReadinessMetrics;
  onJumpStage: (stage: 1 | 2 | 3) => void;
}

export function ReadinessBreakdown({ readiness, onJumpStage }: ReadinessBreakdownProps) {
  const [open, setOpen] = useState(false);

  const penalties = readiness.breakdown ?? [];
  const actions = readiness.topActions ?? [];

  return (
    <div className="mt-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[var(--t-accent)] hover:underline"
      >
        <HelpCircle className="h-3.5 w-3.5" />
        Why this score?
        {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>

      {open && (
        <div className="br-card plate-in mt-2.5 grid gap-4 p-4 text-[13px] md:grid-cols-2">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--t-faint)]">
              Score math
            </p>
            <ul className="mt-2 space-y-1.5">
              <li className="flex items-center justify-between gap-2 border-b border-[var(--t-line)] pb-1.5">
                <span className="text-[var(--t-ink)]">
                  Confirmed core points ({readiness.confirmedCount} verified)
                </span>
                <span className="font-mono font-semibold" style={{ color: "var(--t-ok)" }}>
                  +{readiness.baseScore ?? readiness.score} pts
                </span>
              </li>
              {penalties.map((p) => (
                <li key={p.label} className="flex items-center justify-between gap-2">
                  <span className="text-[var(--t-ink)]">
                    {p.label} ({p.count})
                  </span>
                  <span className="font-mono font-semibold" style={{ color: "var(--t-conf)" }}>
                    {p.points} pts
                  </span>
                </li>
              ))}
              {typeof readiness.rawTotal === "number" && readiness.rawTotal < 0 && (
                <li className="flex items-center justify-between gap-2 text-[12px] text-[var(--t-faint)]">
                  <span>Raw total {readiness.rawTotal} clamped at floor</span>
                  <span className="font-mono">0 pts min</span>
                </li>
              )}
              <li className="flex items-center justify-between gap-2 border-t border-[var(--t-line)] pt-1.5 font-semibold">
                <span className="text-[var(--t-ink)]">Displayed readiness</span>
                <span className="font-mono text-[var(--t-ink)]">{readiness.score}/100</span>
              </li>
            </ul>
            {penalties.length === 0 && (
              <p className="mt-2" style={{ color: "var(--t-ok)" }}>
                No deductions — all core items are clear and verified.
              </p>
            )}
          </div>

          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--t-faint)]">
              Top 3 actions to raise it
            </p>
            {actions.length > 0 ? (
              <ol className="mt-2 space-y-2">
                {actions.map((a, idx) => (
                  <li key={`${a.title}-${idx}`} className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--t-ink)]">{a.title}</p>
                      <p className="text-[12px] text-[var(--t-muted)]">{a.impact}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onJumpStage(a.stage);
                        setOpen(false);
                      }}
                      className="btn-secondary shrink-0 px-2 py-1 text-[11.5px]"
                    >
                      Stage {a.stage}
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-[var(--t-muted)]">All open questions and conflicts are resolved.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
