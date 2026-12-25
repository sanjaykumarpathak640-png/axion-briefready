"use client";

import { useEffect } from "react";
import { Copy, FolderOpen } from "lucide-react";
import type { BriefProject } from "@/lib/types";

interface DuplicateProjectDialogProps {
  existing: BriefProject | null;
  onOpenExisting: (project: BriefProject) => void;
  onCreateCopy: () => void;
  onCancel: () => void;
}

export function DuplicateProjectDialog({
  existing,
  onOpenExisting,
  onCreateCopy,
  onCancel,
}: DuplicateProjectDialogProps) {
  useEffect(() => {
    if (!existing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [existing, onCancel]);

  if (!existing) return null;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dup-title"
      onClick={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div className="br-card plate-in w-full max-w-md p-6">
        <p className="br-kicker">Already analyzed</p>
        <h3 id="dup-title" className="mt-1 font-display text-[1.5rem] leading-tight">
          Duplicate message found
        </h3>
        <p className="mt-2 text-[14px] leading-relaxed text-[var(--t-muted)]">
          This exact client message was already analyzed as{" "}
          <strong className="text-[var(--t-ink)]">“{existing.name}”</strong> (Readiness{" "}
          {existing.readiness.score}/100). Would you like to open it or create a new copy?
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onCancel} className="btn-quiet px-3 py-2 text-[13.5px]">
            Cancel
          </button>
          <button type="button" onClick={onCreateCopy} className="btn-secondary px-3.5 py-2 text-[13.5px]">
            <Copy className="h-3.5 w-3.5" />
            Create new copy
          </button>
          <button
            type="button"
            onClick={() => onOpenExisting(existing)}
            className="btn-primary px-4 py-2 text-[13.5px]"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Open existing
          </button>
        </div>
      </div>
    </div>
  );
}
