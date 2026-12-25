"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";

const STEPS = [
  { at: 0, short: "Mask", label: "Masking personal details" },
  { at: 0.35, short: "Extract", label: "Extracting explicit statements" },
  { at: 0.75, short: "Verify", label: "Verifying quotes word for word" },
  { at: 1.15, short: "Check", label: "Flagging missing decisions & conflicts" },
  { at: 1.55, short: "Brief", label: "Drafting the brief and readiness score" },
];

interface AnalyzingModalProps {
  open: boolean;
  done: boolean;
  onCancel?: () => void;
}

export function AnalyzingModal({ open, done, onCancel }: AnalyzingModalProps) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!open) {
      setElapsed(0);
      return;
    }
    const start = Date.now();
    const id = window.setInterval(() => {
      setElapsed((Date.now() - start) / 1000);
    }, 100);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open) return null;

  const completed = done
    ? STEPS.length
    : STEPS.filter((s) => elapsed >= s.at + 0.32).length;
  const activeIdx = done ? STEPS.length - 1 : Math.min(completed, STEPS.length - 1);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 overflow-y-auto p-4 backdrop-blur-[6px]"
      style={{ background: "color-mix(in srgb, var(--t-bg) 82%, transparent)" }}
      role="dialog"
      aria-modal="true"
      aria-label="Analysing the request"
    >
      {/* Top 5-step workbench bar */}
      <ol
        aria-label="Review steps"
        className="flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-[var(--t-line)] bg-[var(--t-paper)] px-2.5 py-1.5 shadow-sm"
      >
        {STEPS.map((s, i) => {
          const isDone = done || i < activeIdx;
          const isOn = !done && i === activeIdx;
          return (
            <li
              key={s.short}
              aria-current={isOn ? "step" : undefined}
              className="flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11.5px] transition-colors"
              style={{
                background: isOn
                  ? "var(--t-ink)"
                  : isDone
                  ? "var(--t-ok-bg)"
                  : "transparent",
                color: isOn
                  ? "var(--t-bg)"
                  : isDone
                  ? "var(--t-ok)"
                  : "var(--t-faint)",
              }}
            >
              <span>0{i + 1}</span>
              <span className="font-sans font-medium">{s.short}</span>
            </li>
          );
        })}
      </ol>

      <div className="br-card plate-in w-full max-w-[860px] p-6 sm:p-10">
        <div className="grid items-center gap-8 md:grid-cols-[300px_1fr]">
          {/* Left: Real BriefReady desk & animated magnifying glass artwork */}
          <div className="relative mx-auto flex w-full max-w-[290px] flex-col items-center">
            <div className="relative h-[260px] w-[260px] overflow-hidden rounded-[14px] border border-[var(--t-line)] bg-[var(--t-well)] sm:h-[280px] sm:w-[280px]">
              {/* Viewfinder corner ticks */}
              <span className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 border-l-2 border-t-2 border-[var(--t-accent)]/60" />
              <span className="pointer-events-none absolute right-2.5 top-2.5 h-3.5 w-3.5 border-r-2 border-t-2 border-[var(--t-accent)]/60" />
              <span className="pointer-events-none absolute bottom-2.5 left-2.5 h-3.5 w-3.5 border-b-2 border-l-2 border-[var(--t-accent)]/60" />
              <span className="pointer-events-none absolute bottom-2.5 right-2.5 h-3.5 w-3.5 border-b-2 border-r-2 border-[var(--t-accent)]/60" />

              <img
                src="/theme/reviewing-desk.svg"
                alt=""
                aria-hidden="true"
                className="absolute inset-0 h-full w-full object-contain p-2"
              />
              <img
                src="/theme/reviewing-lens.svg"
                alt=""
                aria-hidden="true"
                className="br-review-lens absolute inset-0 h-full w-full object-contain p-2"
              />
            </div>
            <p className="mt-2.5 font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--t-faint)]">
              {done
                ? "Live pipeline · review complete"
                : `Live pipeline · step 0${activeIdx + 1} of 05`}
            </p>
          </div>

          {/* Right: Live review pill, timer, heading & connected step rail */}
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center gap-2.5">
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider"
                style={{
                  background: done ? "var(--t-ok-bg)" : "var(--t-accent-soft)",
                  color: done ? "var(--t-ok)" : "var(--t-accent)",
                  borderColor: done
                    ? "var(--t-ok)"
                    : "color-mix(in srgb, var(--t-accent) 40%, transparent)",
                }}
              >
                <span
                  className="br-dot"
                  style={{ background: done ? "var(--t-ok)" : "var(--t-accent)" }}
                />
                {done ? "Complete" : "Live review"}
              </span>
              <span className="font-mono text-[12px] tabular-nums text-[var(--t-muted)]">
                {elapsed.toFixed(1)} s
              </span>
              <span className="text-[12px] text-[var(--t-faint)]">usually a few seconds</span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-[2rem] leading-tight sm:text-[2.5rem]">
                {done ? "Review complete" : "Reviewing the request"}
              </h2>
              {done && (
                <span
                  className="inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider"
                  style={{
                    background: "var(--t-ok-bg)",
                    color: "var(--t-ok)",
                    borderColor: "var(--t-ok)",
                  }}
                >
                  <Check className="h-3 w-3" strokeWidth={3} />
                  100% VERIFIED
                </span>
              )}
            </div>

            <p className="mt-1.5 text-[14.5px] text-[var(--t-muted)]">
              Verifying every requirement against the client’s exact words.
            </p>

            <ol className="mt-5 space-y-1.5 border-l border-[var(--t-line)] pl-4">
              {STEPS.map((step, i) => {
                const state =
                  done || i < activeIdx ? "done" : i === activeIdx ? "active" : "waiting";
                return (
                  <li
                    key={step.label}
                    className="relative flex items-center gap-3 rounded-md px-2.5 py-1.5 text-[15px] transition-colors"
                    style={{
                      background:
                        state === "active"
                          ? "color-mix(in srgb, var(--t-accent) 13%, transparent)"
                          : "transparent",
                      opacity: state === "waiting" ? 0.55 : 1,
                    }}
                  >
                    {state === "done" ? (
                      <span
                        className="grid h-5 w-5 shrink-0 place-items-center rounded-full"
                        style={{ background: "var(--t-ok)", color: "var(--t-paper)" }}
                      >
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </span>
                    ) : (
                      <span
                        className="br-dot"
                        style={{
                          width: 10,
                          height: 10,
                          marginLeft: 5,
                          marginRight: 5,
                          background: state === "active" ? "var(--t-accent)" : "var(--t-line)",
                        }}
                      />
                    )}
                    <span
                      className="font-mono text-[12px]"
                      style={{ color: state === "done" ? "var(--t-ok)" : "var(--t-faint)" }}
                    >
                      0{i + 1}
                    </span>
                    <span className="text-[var(--t-ink)]">{step.label}</span>
                  </li>
                );
              })}
            </ol>

            {onCancel && !done && (
              <div className="mt-5">
                <button
                  type="button"
                  onClick={onCancel}
                  className="btn-secondary px-4 py-1.5 text-[13px]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
