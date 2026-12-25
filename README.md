# BriefReady

BriefReady is an AI-powered **client brief intelligence platform** built with Next.js, React, TypeScript, and Tailwind CSS. It transforms unstructured client emails, chats, and meeting notes into evidence-backed project briefs with programmatic **"No quote, no claim"** source verification.

## Visual & Editorial Design

Recreated faithfully from the BriefReady reference direction (`https://briefready-gamma.vercel.app/`):
- **Walnut, archival paper & brass palette** with both **Light mode** (`#f6f1e7` paper) and **Dark mode** (`#171411` walnut) via the header theme toggle.
- **Typography:** `Newsreader` (editorial serif headings), `IBM Plex Sans` (UI/body), and `IBM Plex Mono` (badges, metrics, and readouts).
- **Signature header:** Sticky top bar with walnut accent strip and brass hairline.
- **Accessible evidence highlighting:** Every requirement status uses both color and distinct underline style (`solid` green = Confirmed, `dashed` amber = Unclear, `dotted` purple = Needs check, `wavy` red = Conflict).

## Core Features

1. **Client Request Composer (`/`):**
   - Multi-paragraph text area with live character counter (`20–25,000` chars).
   - **Project type (Industry lens) pills:** `Auto-detect`, `Web & app`, `Creator sponsorship`, `Video editing`, and `Brand & design`.
   - Drag-and-drop or browse to import `.eml`, `.txt`, and `.md` files.
   - Sample brief loaders (Yoga Studio, Indie Game, Restaurant Redesign, and Multi-Message Email with Conflicts & Prompt Injection).
   - Automatic client-side and server-side **PII masking** (emails, phone numbers, accidental API keys) before calling Gemini.
2. **Programmatic Quote Verification Gate (`src/lib/verifier.ts`):**
   - Every `CONFIRMED` requirement must contain a verbatim substring matching the client's original message.
   - Altered or unquoted claims are **automatically downgraded to `NEEDS CHECK`**.
   - Editing the source message immediately re-checks every quotation and flags invalidated evidence.
   - Prompt-injection guard ignores meta-instructions aimed at manipulating the analyzer.
3. **4-Stage Interactive Workspace (`/workspace`):**
   - **Stage 1 — What we understood:** Split-pane source highlighter, filterable/editable requirement cards, scope conflict detector (never auto-resolved), prompt-injection warning, and Assumption Control panel.
   - **Stage 2 — Key clarifications needed:** Prioritized questions (`HIGH`/`MEDIUM`/`LOW`), **Terms Guard** flagging vague wording (`modern`, `premium`, `quickly`, `easy to update`, etc.) with copyable replies, email/bullet/Markdown copy buttons, inline editing, and answer tracking.
   - **Stage 3 — Proposed scope & optional ideas:** Editable deliverables & acceptance criteria checklist (add, edit, delete, reorder, verify — editing a verified criterion **automatically invalidates verification**), optional ideas kept separate from readiness until promoted, timeline date cues, and dependencies.
   - **Stage 4 — Final developer-ready brief:** Editable 10-section structured brief (unresolved items remain explicitly labeled **`TO BE CONFIRMED`**), ready-to-copy Developer Build Prompt, **Download Markdown (`.md`)**, **Export JSON (`.json`)**, **Copy Brief**, and clean **Print / PDF**.
4. **Multi-Project Workspace & Persistence:**
   - LocalStorage persistence seeded with two realistic sample projects on first load.
   - Create, switch, rename, and delete projects (with confirmation dialogs).
   - Validated JSON workspace import with confirmation before replacing existing data.

## Tech Stack

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript
- **Styling:** Tailwind CSS v4 + custom CSS design tokens
- **Icons:** Lucide React
- **AI Backend:** Optional Google Gemini API (`GEMINI_API_KEY`) via server route `/api/analyze`, with automatic fallback to a deterministic local analyzer when unconfigured or unreachable.

## Local Setup

```bash
cd briefready
npm install
cp .env.example .env.local
# Optionally set GEMINI_API_KEY in .env.local
npm run dev
```

Open `http://localhost:3000`.

### Environment Variables (`.env.example`)

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | No | Enables live Google Gemini analysis on `/api/analyze`. Never exposed to the browser. |
| `GEMINI_MODEL` | No | Optional Gemini model name (defaults to `gemini-2.0-flash`). |

When `GEMINI_API_KEY` is omitted, BriefReady transparently runs its local deterministic analyzer with the exact same character-by-character quote verification engine.

## Deployment (Vercel)

1. Push the `briefready` directory to GitHub (or deploy directly with `vercel`).
2. In your Vercel project settings, optionally add `GEMINI_API_KEY` (and `GEMINI_MODEL`).
3. Deploy — Next.js App Router API routes (`/api/analyze`, `/api/health`) run as serverless functions automatically.

## Reference Assumptions & Notes

- The live reference site's static assets and stylesheet tokens (`theme.css`, `lens.css`, `workflow.css`, `council-fixes.css`) were inspected directly to reproduce its exact visual design system, copy, sample briefs, and 4-stage workflow.
- Because the browser subagent's Chrome DevTools MCP server was unavailable in this session, visual verification was performed via static asset/style analysis, production build verification, and live HTTP route probing.
- Real-time cloud sync / Firebase authentication and Three.js 3D desk scroll animation from the reference were omitted in favor of a fast, self-contained, local-first workspace with full import/export portability.
