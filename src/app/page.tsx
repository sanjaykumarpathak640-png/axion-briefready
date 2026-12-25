"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  FileCheck2,
  Scale,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { AnalyzingModal } from "@/components/AnalyzingModal";
import { DeskStory } from "@/components/DeskStory";
import { DuplicateProjectDialog } from "@/components/DuplicateProjectDialog";
import { Header } from "@/components/Header";
import { LandingComposer } from "@/components/LandingComposer";
import { PrivacyPill } from "@/components/PrivacyPill";
import { useToast } from "@/components/ToastProvider";
import { SAMPLE_BRIEFS } from "@/lib/samples";
import {
  loadDraft,
  loadProjects,
  saveDraft,
  saveProjects,
  setActiveProjectId,
} from "@/lib/storage";
import type { AnalyzeApiResponse, BriefProject, LensId } from "@/lib/types";
import { simpleHash } from "@/lib/verifier";

const ACCURACY_CARDS = [
  {
    icon: FileCheck2,
    title: "No quote, no confirmation",
    text: "A requirement is only marked Confirmed if BriefReady can point to the exact words in the request. Quotes are checked character by character against your text.",
  },
  {
    icon: ShieldAlert,
    title: "Unverifiable becomes “Needs check”",
    text: "If a claim cannot be backed with a real verbatim quote from the client message, it is downgraded automatically instead of being shown as fact.",
  },
  {
    icon: Scale,
    title: "Conflicts are never auto-resolved",
    text: "When two statements contradict each other, both stay open side by side and a clarification question is drafted for the client.",
  },
  {
    icon: Sparkles,
    title: "Ideas stay separate from scope",
    text: "Suggested or “maybe” features are labelled optional and only join the brief when you promote them — readiness ignores them until approved.",
  },
];

const METRICS_ROWS = [
  { num: "94.9%", label: "Points extracted correctly", sub: "Extraction F1 against the reference answers (validation set)", good: false },
  { num: "0%", label: "Confirmed without a quote", sub: "Every Confirmed point cites the client’s own words", good: true },
  { num: "68.1%", label: "Missing decisions found", sub: "F1 for decisions the request leaves open", good: false },
  { num: "79%", label: "Questions worth asking", sub: "Share of suggested questions judged relevant", good: false },
];

export default function HomePage() {
  const router = useRouter();
  const { notify } = useToast();

  const [text, setText] = useState("");
  const [projectName, setProjectName] = useState("");
  const [nameSource, setNameSource] = useState<"auto" | "user">("auto");
  const [lens, setLens] = useState<LensId>("auto");
  const [aiMode, setAiMode] = useState<"gemini" | "local">("local");
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisDone, setAnalysisDone] = useState(false);
  const [duplicateProject, setDuplicateProject] = useState<BriefProject | null>(null);

  useEffect(() => {
    const draft = loadDraft();
    if (draft.text) setText(draft.text);
    // Only restore saved draft name if user explicitly kept a matching message (avoid stale auto names)
    if (draft.name) {
      setProjectName(draft.name);
      setNameSource("user");
    }
    if (["auto", "web_dev", "creator", "video_editor", "designer"].includes(draft.lens)) {
      setLens(draft.lens as LensId);
    }

    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => {
        if (d?.mode === "gemini") setAiMode("gemini");
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    // Only persist draft name when user typed it explicitly — never persist stale auto-filled names
    saveDraft(text, nameSource === "user" ? projectName : "", lens);
  }, [text, projectName, nameSource, lens]);

  function handleTextChange(nextText: string) {
    if (nextText !== text && nameSource === "auto" && projectName) {
      setProjectName("");
    }
    setText(nextText);
  }

  function handleProjectNameChange(nextName: string, source: "auto" | "user" = "user") {
    setProjectName(nextName);
    setNameSource(source);
  }

  function scrollToSection(id: string) {
    const target = id === "how" ? "desk-story" : id;
    document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function runAnalyzeRequest() {
    setAnalyzing(true);
    setAnalysisDone(false);

    try {
      const startedAt = Date.now();
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          projectName: projectName.trim() || undefined,
          domain: lens,
        }),
      });
      const data = (await res.json()) as AnalyzeApiResponse & { error?: string };
      if (!res.ok || !data.project) {
        throw new Error(data.error || "Analysis failed.");
      }

      // Brief smooth pause so user can see verification steps finish
      const elapsed = Date.now() - startedAt;
      if (elapsed < 1200) {
        await new Promise((r) => setTimeout(r, 1200 - elapsed));
      }

      const now = new Date().toISOString();
      const newProject: BriefProject = {
        ...data.project,
        id: `proj-${Date.now()}`,
        createdAt: now,
        updatedAt: now,
      };

      const existing = loadProjects();
      saveProjects([newProject, ...existing]);
      setActiveProjectId(newProject.id);

      setAnalysisDone(true);
      if (data.warning) notify(data.warning, "info");
      else notify("Brief analyzed and quotes verified.", "success");

      setTimeout(() => {
        setAnalyzing(false);
        router.push(`/workspace?id=${encodeURIComponent(newProject.id)}`);
      }, 450);
    } catch (err) {
      setAnalyzing(false);
      notify(err instanceof Error ? err.message : "Could not analyze request.", "error");
    }
  }

  function handleAnalyze() {
    if (text.trim().length < 20) return;
    const hash = simpleHash(text);
    const existing = loadProjects();
    const dup = existing.find(
      (p) => p.meta.sourceHash === hash || simpleHash(p.sourceText) === hash
    );
    if (dup) {
      setDuplicateProject(dup);
      return;
    }
    void runAnalyzeRequest();
  }

  return (
    <div className="min-h-screen">
      <Header onScrollSection={scrollToSection} />

      <main className="mx-auto max-w-[1240px] px-4 pt-6 sm:px-6">
        {/* HERO SPLIT */}
        <section className="grid items-start gap-10 pb-14 pt-10 lg:grid-cols-[1fr_1.15fr] lg:gap-14 lg:pt-16">
          <div className="plate-in lg:sticky lg:top-28">
            <span className="br-readout mb-5 xl:hidden">
              <span className="br-dot" style={{ background: "var(--t-ok)" }} />
              No quote, no claim
            </span>

            <h1 className="font-display text-[2.45rem] leading-[1.06] text-[var(--t-ink)] sm:text-[3.35rem] lg:text-[3.7rem]">
              Turn a vague client request into a clear project brief.
            </h1>

            <p className="mt-6 max-w-[50ch] text-[16.5px] leading-[1.6] text-[var(--t-muted)]">
              Paste a client’s message or email. BriefReady shows what they actually asked for, what is vague and what they haven’t decided yet, then drafts a brief you can edit.
            </p>

            <ul className="mt-7 hidden flex-col gap-3 text-[15px] sm:flex">
              <li className="flex items-center gap-3 text-[var(--t-ink)]">
                <span className="br-dot" style={{ background: "var(--t-ok)" }} />
                Confirmed points quote the client word for word
              </li>
              <li className="flex items-center gap-3 text-[var(--t-ink)]">
                <span className="br-dot" style={{ background: "var(--t-vague)" }} />
                Vague words like “modern” and “quickly” are flagged
              </li>
              <li className="flex items-center gap-3 text-[var(--t-ink)]">
                <span className="br-dot" style={{ background: "var(--t-miss)" }} />
                Missing decisions become questions you can send
              </li>
            </ul>
          </div>

          <div className="plate-in" style={{ animationDelay: "90ms" }}>
            <LandingComposer
              value={text}
              onChange={handleTextChange}
              projectName={projectName}
              onProjectNameChange={handleProjectNameChange}
              lens={lens}
              onLensChange={setLens}
              onAnalyze={handleAnalyze}
              loading={analyzing}
              aiMode={aiMode}
            />
          </div>
        </section>
      </main>

      {/* SIGNATURE FULL-BLEED 6-CHAPTER WALNUT DESK WALKTHROUGH */}
      <DeskStory />

      <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
        {/* ACCURACY */}
        <section id="truth" className="scroll-mt-24 py-16">
          <p className="br-kicker">Evidence gate</p>
          <h2 className="mt-2 font-display text-[2rem] leading-[1.08] sm:text-[2.75rem]">
            Accuracy
          </h2>
          <p className="mt-3 max-w-[54ch] text-[15.5px] text-[var(--t-muted)]">
            BriefReady is built to say “we don’t know yet” instead of inventing an answer.
          </p>

          <div className="mt-8 grid gap-5 md:grid-cols-2">
            {ACCURACY_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.title} className="br-card p-6">
                  <div className="flex items-center gap-3">
                    <Icon className="h-5 w-5 shrink-0" style={{ color: "var(--t-accent)" }} />
                    <h3 className="font-display text-[1.35rem] leading-tight text-[var(--t-ink)]">
                      {card.title}
                    </h3>
                  </div>
                  <p className="mt-2.5 text-[14.5px] leading-relaxed text-[var(--t-muted)]">
                    {card.text}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* FULL-BLEED ACCURACY BAND */}
      <section id="accuracy-figures" className="br-accuracy-band mt-4 py-16">
        <div className="mx-auto grid max-w-[1240px] items-center gap-8 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <div>
            <h2 className="font-display text-[2rem] leading-[1.08] sm:text-[2.85rem]">
              How often Gemini gets it right
            </h2>
            <p className="mt-4 max-w-[42ch] text-[15.5px] leading-relaxed text-[var(--t-muted)]">
              <strong>Gemini-only benchmark</strong> measured on 30 synthetic client requests with reference answers (not measured for the deterministic Local Analyzer).
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="br-accuracy-table w-full border-collapse">
              <tbody>
                {METRICS_ROWS.map((row) => (
                  <tr key={row.label}>
                    <td style={row.good ? { color: "var(--t-ok)" } : undefined}>{row.num}</td>
                    <td>
                      <div className="text-[16px] text-[var(--t-ink)]">{row.label}</div>
                      <small className="mt-0.5 block text-[12.5px] text-[var(--t-faint)]">
                        {row.sub}
                      </small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-[12.5px] text-[var(--t-faint)]">
              <AlertTriangle className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />
              <strong>Gemini-only reference benchmark</strong> (validation split, 30 synthetic requests). The Local Analyzer uses deterministic rules and has not been benchmarked on that dataset — add <code>GEMINI_API_KEY</code> in <code>.env.local</code> to enable Gemini mode.
            </p>
          </div>
        </div>
      </section>

      {/* EXAMPLES */}
      <section id="samples" className="mx-auto max-w-[1240px] scroll-mt-24 px-4 py-16 sm:px-6">
        <p className="br-kicker">Try it out</p>
        <h2 className="mt-2 font-display text-[2rem] leading-[1.08] sm:text-[2.75rem]">
          Examples
        </h2>
        <p className="mt-3 max-w-[54ch] text-[15.5px] text-[var(--t-muted)]">
          Put an example in the request box and review it to see the full 4-stage result.
        </p>

        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {SAMPLE_BRIEFS.map((s) => (
            <div key={s.key} className="br-card flex flex-col p-6">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--t-accent)]">
                {s.label}
              </span>
              <p className="mt-3 flex-1 text-[14.5px] leading-relaxed text-[var(--t-ink)]">
                “{s.text}”
              </p>
              <button
                type="button"
                onClick={() => {
                  setText(s.text);
                  setProjectName(s.projectName);
                  setNameSource("auto");
                  setLens(s.lens);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="btn-quiet mt-5 w-fit px-0 py-1 text-[14px] font-medium"
                style={{ color: "var(--t-accent)" }}
              >
                Use this example
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-[var(--t-line)] py-8">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3 px-4 text-[13px] text-[var(--t-faint)] sm:px-6">
          <span>
            <strong className="font-display text-[15px] font-medium text-[var(--t-ink)]">
              BriefReady
            </strong>{" "}
            · Client brief intelligence with programmatic quote verification.
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Requests are analysed by Google Gemini when configured, or locally in your browser/server.
            </span>
            <PrivacyPill />
          </div>
        </div>
      </footer>

      <AnalyzingModal open={analyzing} done={analysisDone} />
      <DuplicateProjectDialog
        existing={duplicateProject}
        onCancel={() => setDuplicateProject(null)}
        onOpenExisting={(existing) => {
          setDuplicateProject(null);
          setActiveProjectId(existing.id);
          router.push(`/workspace?id=${encodeURIComponent(existing.id)}`);
        }}
        onCreateCopy={() => {
          setDuplicateProject(null);
          void runAnalyzeRequest();
        }}
      />
    </div>
  );
}
