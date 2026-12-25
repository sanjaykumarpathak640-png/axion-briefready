"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Header } from "@/components/Header";
import { parseBriefShareHash, type SharedBriefSnapshot } from "@/lib/share-links";

const LABELS: Array<[keyof SharedBriefSnapshot["sections"], string]> = [
  ["overview", "1. Project overview"],
  ["objectives", "2. Project objectives"],
  ["confirmedScope", "3. Confirmed scope"],
  ["deliverables", "4. Deliverables"],
  ["functionalRequirements", "5. Functional requirements"],
  ["nonFunctionalRequirements", "6. Non-functional requirements"],
  ["acceptanceCriteria", "7. Acceptance criteria"],
  ["pendingDecisions", "8. Pending decisions"],
  ["risksAndDependencies", "9. Risks and dependencies"],
  ["clientConfirmationRequirements", "10. Client confirmation requirements"],
];

export default function SharedBriefPage() {
  const [snap, setSnap] = useState<SharedBriefSnapshot | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    setSnap(parseBriefShareHash(window.location.hash));
    setChecked(true);
  }, []);

  return (
    <div className="min-h-screen">
      <Header compact showWorkspaceCta />
      <main className="mx-auto max-w-[860px] px-4 py-10 sm:px-6">
        {!checked ? (
          <p className="py-12 text-center text-[var(--t-muted)]">Loading shared brief…</p>
        ) : !snap ? (
          <div className="br-card p-8 text-center">
            <h1 className="font-display text-[2rem]">Brief link invalid or empty</h1>
            <p className="mt-2 text-[14.5px] text-[var(--t-muted)]">
              Open a project inside the BriefReady workspace and click <strong>Share link</strong> in Stage 4 to generate a read-only link.
            </p>
            <Link href="/workspace" className="btn-primary mt-5 px-5 py-2.5 text-[14px] no-underline">
              Open workspace
            </Link>
          </div>
        ) : (
          <article className="br-card space-y-6 p-6 sm:p-10">
            <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[var(--t-line)] pb-4">
              <Link href="/" className="btn-quiet px-2 py-1 text-[13px] no-underline">
                <ArrowLeft className="h-3.5 w-3.5" /> BriefReady
              </Link>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-secondary px-3.5 py-1.5 text-[13px]"
              >
                <Printer className="h-3.5 w-3.5" /> Print / PDF
              </button>
            </div>

            <header>
              <p className="br-kicker">Read-only project brief · {snap.lensLabel}</p>
              <h1 className="mt-1 font-display text-[2.2rem] leading-tight sm:text-[2.7rem]">
                {snap.name}
              </h1>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[12px] text-[var(--t-muted)]">
                <span>Readiness: {snap.readinessScore}/100 ({snap.readinessLabel})</span>
                <span>Confirmed: {snap.confirmedCount}</span>
                <span>Open conflicts: {snap.openConflictCount}</span>
                <span>Open questions: {snap.openQuestionCount}</span>
              </div>
            </header>

            <div className="space-y-5">
              {snap.truncated && (
                <div
                  className="rounded-[10px] border px-4 py-2.5 text-[13px]"
                  style={{
                    background: "var(--t-vague-bg)",
                    borderColor: "var(--t-vague)",
                    color: "var(--t-vague)",
                  }}
                >
                  Long sections were shortened to keep this share link safe across browsers. Export Markdown for the full document.
                </div>
              )}
              {LABELS.map(([key, label]) => (
                <section key={key} className="border-t border-[var(--t-line)] pt-4">
                  <h2 className="font-display text-[1.35rem] text-[var(--t-ink)]">{label}</h2>
                  <p className="mt-1.5 whitespace-pre-wrap text-[14.5px] leading-relaxed text-[var(--t-muted)]">
                    {snap.sections[key]}
                  </p>
                </section>
              ))}
            </div>

            <footer className="border-t border-[var(--t-line)] pt-4 text-[12px] text-[var(--t-faint)]">
              Shared via BriefReady · Read-only snapshot generated {new Date(snap.updatedAt).toLocaleString()}.
            </footer>
          </article>
        )}
      </main>
    </div>
  );
}
