"use client";

import { useEffect, useState } from "react";
import { Calendar as CalendarIcon, X } from "lucide-react";
import { loadProjects } from "@/lib/storage";
import type { BriefProject, DateCueType } from "@/lib/types";

interface CalendarModalProps {
  open: boolean;
  onClose: () => void;
}

const DATE_TYPE_LABEL: Record<DateCueType, string> = {
  project_deadline: "Project deadline",
  client_asset_delivery: "Client asset delivery",
  meeting_event: "Meeting / event",
  approval_date: "Approval date",
};

export function CalendarModal({ open, onClose }: CalendarModalProps) {
  const [projects, setProjects] = useState<BriefProject[]>([]);

  useEffect(() => {
    if (!open) return;
    setProjects(loadProjects());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const items = projects.flatMap((p) =>
    p.dateCues.map((d) => ({
      projectId: p.id,
      projectName: p.name,
      quote: d.quote,
      typeLabel: d.dateType ? DATE_TYPE_LABEL[d.dateType] : d.parsedLabel,
      dateType: d.dateType ?? "project_deadline",
      risky: d.isRisky,
      confirmed: d.confirmed,
      question: d.question,
    }))
  );

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Project deadlines calendar"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="br-card plate-in w-full max-w-2xl p-6">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--t-line)] pb-4">
          <div>
            <p className="br-kicker flex items-center gap-1.5">
              <CalendarIcon className="h-3.5 w-3.5" />
              Dates across projects
            </p>
            <h2 className="mt-1 font-display text-[1.8rem] leading-tight">
              Calendar &amp; timeline cues
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calendar"
            className="btn-quiet p-1.5"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 max-h-[60vh] space-y-3 overflow-y-auto pr-1">
          {items.map((item, idx) => (
            <div
              key={`${item.projectId}-${idx}`}
              className="rounded-[10px] border border-[var(--t-line)] bg-[var(--t-well)] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--t-accent)]">
                  {item.projectName}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full border border-[var(--t-line)] bg-[var(--t-paper)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--t-muted)]">
                    {item.typeLabel}
                  </span>
                  <span
                    className="rounded px-2 py-0.5 font-mono text-[10.5px] font-semibold"
                    style={{
                      background: item.confirmed
                        ? "var(--t-ok-bg)"
                        : item.risky
                        ? "var(--t-miss-bg)"
                        : "var(--t-accent-soft)",
                      color: item.confirmed
                        ? "var(--t-ok)"
                        : item.risky
                        ? "var(--t-miss)"
                        : "var(--t-accent)",
                    }}
                  >
                    {item.confirmed ? "Confirmed" : "To confirm"}
                  </span>
                </div>
              </div>
              <p className="mt-1.5 font-display text-[17px] italic text-[var(--t-ink)]">
                “{item.quote}”
              </p>
              <p className="mt-1 text-[13px] text-[var(--t-muted)]">{item.question}</p>
            </div>
          ))}

          {items.length === 0 && (
            <p className="py-8 text-center text-[14px] text-[var(--t-faint)]">
              No deadline cues extracted yet. Analyze a client request to populate your calendar.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
