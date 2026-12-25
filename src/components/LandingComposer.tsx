"use client";

import { useRef, useState } from "react";
import {
  FileUp,
  Mic,
  MicOff,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import { LENSES } from "@/lib/lenses";
import { RICH_CONVERSATION_SAMPLE, SAMPLE_BRIEFS } from "@/lib/samples";
import type { LensId } from "@/lib/types";
import { useToast } from "./ToastProvider";

interface LandingComposerProps {
  value: string;
  onChange: (text: string) => void;
  projectName: string;
  onProjectNameChange: (name: string, source?: "auto" | "user") => void;
  lens: LensId;
  onLensChange: (lens: LensId) => void;
  onAnalyze: () => void;
  loading?: boolean;
  aiMode?: "gemini" | "local";
}

const MIN_CHARS = 20;
const MAX_CHARS = 25000;

export function LandingComposer({
  value,
  onChange,
  projectName,
  onProjectNameChange,
  lens,
  onLensChange,
  onAnalyze,
  loading = false,
  aiMode = "local",
}: LandingComposerProps) {
  const { notify } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [recording, setRecording] = useState(false);

  function toggleVoice() {
    if (recording && recognitionRef.current) {
      recognitionRef.current.stop();
      setRecording(false);
      return;
    }
    const SpeechRec =
      (window as unknown as Record<string, new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
        onerror: (e: { error?: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      }>).SpeechRecognition ||
      (window as unknown as Record<string, new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
        onerror: (e: { error?: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      }>).webkitSpeechRecognition;

    if (!SpeechRec) {
      notify("Voice dictation is not supported in this browser. Try Chrome or Edge.", "info");
      return;
    }
    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.continuous = true;
    const base = value.trim() ? `${value.trimEnd()} ` : "";
    rec.onresult = (event) => {
      const parts: string[] = [];
      for (let i = 0; i < event.results.length; i += 1) {
        parts.push(event.results[i][0].transcript);
      }
      onChange(`${base}${parts.join(" ")}`.slice(0, MAX_CHARS));
    };
    rec.onerror = (event) => {
      setRecording(false);
      if (event?.error === "not-allowed" || event?.error === "service-not-allowed") {
        notify("Microphone permission was denied. Allow mic access in browser settings to use Dictate.", "error");
      } else if (event?.error === "no-speech") {
        notify("No speech detected. Please try speaking again.", "info");
      } else if (event?.error && event.error !== "aborted") {
        notify(`Voice dictation error: ${event.error}.`, "error");
      }
    };
    rec.onend = () => setRecording(false);
    recognitionRef.current = rec;
    try {
      setRecording(true);
      rec.start();
      notify("Listening… click Stop when done speaking.", "info");
    } catch {
      setRecording(false);
      notify("Could not start voice dictation. Check microphone permissions.", "error");
    }
  }

  const trimmedLen = value.trim().length;
  const charLen = value.length;
  const tooShort = trimmedLen > 0 && trimmedLen < MIN_CHARS;
  const tooLong = charLen > MAX_CHARS;
  const canSubmit = trimmedLen >= MIN_CHARS && !tooLong && !loading;

  function isSampleOrEmpty(text: string): boolean {
    const t = text.trim();
    if (!t) return true;
    if (SAMPLE_BRIEFS.some((s) => s.text.trim() === t)) return true;
    if (RICH_CONVERSATION_SAMPLE.text.trim() === t) return true;
    if (LENSES.some((l) => l.sampleText?.trim() === t)) return true;
    return false;
  }

  function handleSelectLens(next: LensId) {
    onLensChange(next);
    const found = LENSES.find((l) => l.id === next);
    if (found?.sampleText && isSampleOrEmpty(value)) {
      onChange(found.sampleText);
      onProjectNameChange("", "auto");
    }
  }

  async function readUploadedFile(file: File) {
    try {
      const text = await file.text();
      if (!text.trim()) {
        notify("That file appears to be empty.", "error");
        return;
      }
      // Basic .eml cleanup: keep Subject + From + body
      const cleaned = file.name.toLowerCase().endsWith(".eml")
        ? text.replace(/\r\n/g, "\n").trim()
        : text.trim();
      onChange(cleaned.slice(0, MAX_CHARS));
      if (!projectName.trim()) {
        onProjectNameChange(file.name.replace(/\.(eml|txt|md)$/i, "").slice(0, 60));
      }
      notify(`Loaded “${file.name}” into the request box.`, "success");
    } catch {
      notify("Could not read that file. Please paste the text directly.", "error");
    }
  }

  return (
    <div className="br-card p-5 sm:p-6">
      {/* Project Type (Industry Lens) pills */}
      <div className="mb-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span id="br-lens-label" className="text-[13px] font-semibold text-[var(--t-ink)]">
            Project type
          </span>
          <div
            role="radiogroup"
            aria-labelledby="br-lens-label"
            className="flex flex-wrap gap-1.5"
          >
            {LENSES.map((l) => {
              const active = l.id === lens;
              return (
                <button
                  key={l.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => handleSelectLens(l.id)}
                  className="br-lens-pill"
                >
                  {l.label}
                </button>
              );
            })}
          </div>
        </div>
        <p className="mt-2 text-[12.5px] text-[var(--t-faint)]">
          Adds the checks that matter for this kind of work. Picking a type fills in an example if the box is empty.
        </p>
      </div>

      {/* Optional project name */}
      <div className="mb-3">
        <label htmlFor="project-name" className="sr-only">
          Project name (optional)
        </label>
        <input
          id="project-name"
          type="text"
          value={projectName}
          onChange={(e) => onProjectNameChange(e.target.value, e.target.value.trim() ? "user" : "auto")}
          placeholder="Project name (optional — auto-detected from message)"
          className="w-full rounded-[10px] border border-[var(--t-line)] bg-[var(--t-paper)] px-3.5 py-2 text-[14px] text-[var(--t-ink)] placeholder:text-[var(--t-faint)] focus:border-[var(--t-accent)] focus:outline-none"
        />
      </div>

      {/* Framed request textarea */}
      <div
        className={`br-well relative transition-colors ${
          dragging ? "!border-[var(--t-accent)] ring-2 ring-[var(--t-accent)]/30" : ""
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) readUploadedFile(f);
        }}
      >
        <label htmlFor="request" className="sr-only">
          Client request
        </label>
        <textarea
          id="request"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && canSubmit) {
              e.preventDefault();
              onAnalyze();
            }
          }}
          spellCheck
          placeholder="Paste any client request, email thread, or meeting notes here… (e.g., 'Build a modern website quickly with 20 day deadline and ₹2,00,000 budget')"
          className="block min-h-[220px] w-full resize-y bg-transparent px-4 py-4 text-[15px] leading-[1.68] text-[var(--t-ink)] placeholder:text-[var(--t-faint)] focus:outline-none sm:min-h-[250px] sm:px-5"
        />
        {dragging && (
          <div
            className="pointer-events-none absolute inset-0 grid place-items-center rounded-[14px] backdrop-blur-[2px]"
            style={{ background: "color-mix(in srgb, var(--t-paper) 88%, transparent)" }}
          >
            <div className="flex items-center gap-2 font-medium text-[var(--t-accent)]">
              <Upload className="h-5 w-5" />
              Drop .eml, .txt, or .md file to load
            </div>
          </div>
        )}
      </div>

      {/* Validation hint */}
      {tooShort && (
        <p className="mt-2 text-[12.5px]" style={{ color: "var(--t-vague)" }}>
          Add at least {MIN_CHARS - trimmedLen} more characters so BriefReady has enough text to analyze.
        </p>
      )}
      {tooLong && (
        <p className="mt-2 text-[12.5px]" style={{ color: "var(--t-conf)" }}>
          Too long: shorten the text below {MAX_CHARS.toLocaleString()} characters.
        </p>
      )}

      {/* Quick sample loaders */}
      <div className="mt-3.5 flex flex-wrap gap-2">
        {SAMPLE_BRIEFS.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => {
              onChange(s.text);
              onProjectNameChange(s.projectName, "auto");
              onLensChange(s.lens);
            }}
            className="btn-secondary px-3 py-1.5 text-[12.5px]"
          >
            <Sparkles className="h-3.5 w-3.5" style={{ color: "var(--t-accent)" }} />
            Example: {s.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            onChange(RICH_CONVERSATION_SAMPLE.text);
            onProjectNameChange(RICH_CONVERSATION_SAMPLE.projectName, "auto");
            onLensChange("web_dev");
          }}
          className="btn-secondary px-3 py-1.5 text-[12.5px]"
        >
          <Sparkles className="h-3.5 w-3.5" style={{ color: "var(--t-conf)" }} />
          Example: Conflicts & email
        </button>
      </div>

      {/* Utility bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".eml,.txt,.md,text/plain,message/rfc822"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) readUploadedFile(f);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="btn-secondary px-3 py-1.5 text-[12.5px]"
          >
            <FileUp className="h-3.5 w-3.5" />
            Import .eml / .txt
          </button>
          <button
            type="button"
            onClick={toggleVoice}
            className="btn-secondary px-3 py-1.5 text-[12.5px]"
            style={
              recording
                ? {
                    borderColor: "var(--t-conf)",
                    background: "var(--t-conf-bg)",
                    color: "var(--t-conf)",
                  }
                : undefined
            }
          >
            {recording ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            {recording ? "Stop dictating" : "Dictate"}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange("");
                onProjectNameChange("");
              }}
              className="btn-quiet px-2.5 py-1.5 text-[12.5px]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>

        <span
          className="br-readout tabular-nums"
          style={tooLong ? { color: "var(--t-conf)", borderColor: "var(--t-conf)" } : undefined}
        >
          <span
            className="br-dot"
            style={{
              background: tooLong
                ? "var(--t-conf)"
                : canSubmit
                ? "var(--t-ok)"
                : trimmedLen > 0
                ? "var(--t-vague)"
                : "var(--t-line)",
            }}
          />
          {charLen.toLocaleString()} / {MAX_CHARS.toLocaleString()}
        </span>
      </div>

      {/* Primary submit button */}
      <button
        type="button"
        disabled={!canSubmit}
        onClick={onAnalyze}
        className="btn-primary mt-4 w-full px-5 py-3 text-[15px]"
      >
        {loading ? "Reviewing request…" : "Review request"}
        <span className="ml-1 hidden rounded border border-current/25 px-1.5 py-0.5 font-mono text-[10.5px] opacity-75 sm:inline">
          Ctrl + Enter
        </span>
      </button>

      {/* Privacy & engine footer line */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--t-faint)]">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--t-ok)" }} />
          Emails and phone numbers are masked before AI analysis.
        </span>
        <span className="font-mono text-[11px]">
          Engine: {aiMode === "gemini" ? "Google Gemini + Quote Gate" : "Local Analyzer + Quote Gate"}
        </span>
      </div>
    </div>
  );
}
