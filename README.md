# BriefReady

**Team AXION · IIT Patna**

**Live demo:** https://briefready-hazel.vercel.app/  
**Last updated:** December 29, 2026

> **Note on analysis mode:** The live deployment currently runs the **rule-based Local Analyzer** with exact word-for-word quote verification (no API key required). Google Gemini AI integration is **optional**.

---

## The Problem

Client requests rarely arrive as clean specifications. They show up across forwarded emails, chat threads, and Hinglish messages filled with vague adjectives (`"modern"`, `"premium"`, `"jaldi"`), contradictory budgets or deadlines, missing ownership decisions, and unverified assumptions. When teams guess what a client meant, scope creep, missed expectations, and rework follow.

BriefReady turns an unstructured client message into a structured, evidence-backed project brief under one core rule:

> **No quote, no claim.**

---

## Features

- **Client Request Composer (`/`):**
  - Paste multi-paragraph English or Hinglish messages (`20–25,000` characters) or import `.eml`, `.txt`, and `.md` files.
  - Project type lenses (`Auto-detect`, `Web & app`, `Creator sponsorship`, `Video editing`, and `Brand & design`).
  - Built-in sample briefs (including conflicting statements and a prompt-injection test line).
  - Voice dictation support with clear error messaging when browser support or microphone permission is unavailable.
- **Programmatic Quote Verification (`src/lib/verifier.ts`):**
  - Every confirmed or unclear message-based requirement is checked verbatim against the original client text.
  - Unsupported or altered quotes are downgraded to `NEEDS CHECK`.
  - Prompt-injection lines attempting to override analysis rules are flagged and ignored.
  - PII masking (`src/lib/pii.ts`) redacts emails, phone numbers, and API-key patterns before any optional Gemini call.
- **4-Stage Workspace (`/workspace`):**
  1. **What we understood:** Split-pane source highlighter, status filters (`CONFIRMED`, `UNCLEAR`, `MISSING`, `NEEDS CHECK`), conflict detector (conflicting items stay `UNCLEAR` until resolved with an explicit option or typed decision), **Why this score?** breakdown, and duplicate-project detection.
  2. **Key clarifications needed:** Prioritized questions (`HIGH`/`MEDIUM`/`LOW`), **Terms Guard** for vague wording with word-boundary-safe quotes, copyable email/bullet/Markdown follow-ups, client answer link (`/answer`), and paste-client-reply matching with **Preview → Apply / Cancel**.
  3. **Proposed scope & optional ideas:** Editable deliverables & acceptance-criteria checklist (editing a verified criterion invalidates its verification), conditional **optional ideas** kept separate until promoted, categorized date cues (`project deadline`, `client asset delivery`, `meeting/event`, `approval date`), and dependencies.
  4. **Final developer-ready brief:** Editable 10-section brief where unresolved items stay labeled **`TO BE CONFIRMED`**, developer build prompt, **Download Markdown**, **Export JSON**, **Copy brief**, read-only **Share link** (`/brief`), and **Print / PDF**.
- **Client Share Links & Multi-Project Persistence:**
  - Local-first `localStorage` workspace with create, rename, delete, validated JSON import (with confirmation), and PII-scrubbed URL-hash `/answer` and `/brief` links that open without the sender's `localStorage`.
- **Editorial Theme & Responsive Layout:**
  - Light (archival paper) and Dark (walnut) themes with `Newsreader`, `IBM Plex Sans`, and `IBM Plex Mono`, lazy-loaded Three.js 3D desk storytelling with reduced-motion/low-spec static fallback, and responsive mobile navigation (`360px+`).

---

## How It Works

1. **Input & PII masking:** Client text is checked for length (`20–25,000` chars) and sensitive patterns (emails, phones, key-like strings) are masked before optional external AI analysis.
2. **Analysis (`POST /api/analyze`):**
   - If `GEMINI_API_KEY` is configured on the server, the masked request is sent to Google Gemini (`x-goog-api-key` header, default model `gemini-3.5-flash-lite`), falling back automatically to the Local Analyzer on timeout, quota, or API/JSON errors.
   - Otherwise, BriefReady runs its deterministic rule-based **Local Analyzer** directly (`src/lib/local-analyzer.ts`).
3. **Shared post-processing (`src/lib/post-process.ts`) & quote gate (`src/lib/verifier.ts`):** Both paths pass through identical logic that enforces verbatim quotes, keeps open-conflict items `UNCLEAR`, eliminates false `MISSING` claims, categorizes dates by local context, deduplicates requirements/questions, formats currency (`$12,000`, `₹2,00,000`), and computes the additive readiness score.
4. **Interactive resolution:** Conflict resolutions (`src/lib/conflict-resolution.ts`) and client answers (`src/lib/answer-resolution.ts`) update linked requirements, questions, readiness score, brief sections, exports, and share links without presenting typed decisions as verbatim quotes from the original message.

---

## Tech Stack (from the codebase)

- **Framework:** Next.js `15.5.31` (App Router)
- **UI Runtime:** React `19.0.9` & React DOM `19.0.9`
- **Language:** TypeScript `5.8.3`
- **Styling:** Tailwind CSS `4.1.8` (`@tailwindcss/postcss`) + custom CSS tokens (`src/app/globals.css`)
- **Icons:** `lucide-react` `^0.511.0`
- **3D Visuals:** Vendored Three.js assets in `public/vendor/three/` with lazy-loaded GLB/WebP scene (`public/desk/`)
- **Optional AI Backend:** Google Gemini REST API (`generativelanguage.googleapis.com`, `x-goog-api-key` header, default `gemini-3.5-flash-lite`) via `/api/analyze` and `/api/health`
- **Storage & Sharing:** Browser `localStorage` + PII-scrubbed URL hash links (`/brief`, `/answer`)
- **Testing:** TypeScript + Node built-in test runner (`node --test`) — `tests/acceptance.test.ts` and `tests/regression.test.ts` (24 tests)
- **Deployment:** Vercel (Next.js App Router)

---

## How to Run Locally

```bash
npm install
cp .env.example .env.local
# Optional: set GEMINI_API_KEY (and optionally GEMINI_MODEL) in .env.local
npm run dev
```

Open `http://localhost:3000`.

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Build the production bundle |
| `npm run start` | Start the production server |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Compile and run all 24 acceptance & regression tests |

### Environment Variables (`.env.example`)

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | No | Server-only Google AI Studio key enabling optional Gemini analysis on `/api/analyze`. Never exposed to the browser. |
| `GEMINI_MODEL` | No | Optional Gemini model override (defaults to `gemini-3.5-flash-lite`). |

Without `GEMINI_API_KEY`, BriefReady runs cleanly using the rule-based Local Analyzer.

---

## Project History

This repository builds on earlier BriefReady work, refining the evidence-verification pipeline, conflict and client-answer resolution, Hinglish support, PII masking, responsive mobile layout, share links, and production deployment readiness.

**Contributor credits:** _(Add Team AXION contributor names, roles, and GitHub handles here.)_
