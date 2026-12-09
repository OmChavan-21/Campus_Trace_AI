# CampusTrace AI — The Lost &amp; Found Detective

**CampusTrace AI** is an AI-powered campus lost-and-found investigation, private ownership verification, and custody recovery platform built with Next.js, TypeScript, Tailwind CSS, and SQLite.

Rather than treating lost-and-found as a passive bulletin board or trusting raw similarity scores as proof of ownership, CampusTrace AI orchestrates six specialized agents to triage matches, inspect visual evidence, evaluate campus geography and chronology, synthesize redacted ownership challenges, and enforce a verification gate before custody release.

---

## Key Features

- **Six-Page SaaS Investigation Console**:
  - **Dashboard (`/`)**: Live KPIs (Total Lost, Found, Potential Matches, Recovered Items), AI engine status indicator, active Priority Match Candidates, recent campus intake feed, and one-click repeatable **Reset Demo**.
  - **Report Lost (`/report-lost`) & Report Found (`/report-found`)**: Intake forms with campus location presets, date/time, image upload (persisted locally and previewed immediately), and a protected **Private Ownership Proof / Held-Back Detail** field.
  - **Matches (`/matches`)**: Explainable candidate match pairs with a 5-dimension score breakdown (Category, Text & Attribute Similarity, Campus Location Proximity, Time Consistency, and Image Similarity) and an explicit investigative-triage-only disclaimer.
  - **Investigation Room (`/investigations`)**: Executes the 6-agent workflow on any active match, displaying each agent's **Input**, **Output**, **Execution Status**, **Weighted Contribution**, **Mode Badge** (`Live Gemini AI` vs. `Deterministic Fallback`), reasoning steps, and inspectable JSON. Clearly separates active leads from **Historical Completed Recoveries**.
  - **Recovery (`/recovery`)**: Presents redacted ownership challenge questions, grades claimant answers privately server-side, and locks custody handover until ownership verification succeeds.
- **Repeatable Campus Demo Dataset**: Pre-seeded with 12 realistic campus reports, including a **Black Leather Bifold Wallet** (`LOST-101`) lost near Main Library and its matching **Black Bifold Leather Wallet** (`FOUND-201`) found at Main Library Courtyard Entrance, plus a closed historical recovery (`M-LOST-105-FOUND-205`).

---

## Six-Agent Architecture

When an investigation runs via `POST /api/investigations`, [orchestrator.ts](src/lib/agents/orchestrator.ts) executes five specialist agents and passes their structured JSON outputs to the Master Detective:

1. **Vision Agent** (`src/lib/agents/visionAgent.ts`): Inspects uploaded raster images (`PNG`, `JPG`, `WEBP`, `GIF`) for visual similarity, color cues, materials, and discrepancies.
2. **Matching Agent** (`src/lib/agents/matchingAgent.ts`): Evaluates category alignment, morphological stems, semantic concept vectors, and color/attribute contradictions.
3. **Context Agent** (`src/lib/agents/contextAgent.ts`): Computes campus building cluster relationships, walking distance/time estimates, loss-to-found chronology windows, and recommends the nearest campus custody desk.
4. **Verification Agent** (`src/lib/agents/verificationAgent.ts`): Synthesizes 2–3 private ownership questions from held-back item secrets without exposing expected answers publicly.
5. **Recovery Coordinator** (`src/lib/agents/recoveryCoordinator.ts`): Assigns the custody desk and enforces the verification gate (`awaiting_verification` → `verified_ready_for_pickup` → `handed_over`).
6. **Master Detective** (`src/lib/agents/masterDetective.ts`): Aggregates specialist findings, synchronizes weighted score contributions, flags cross-agent conflicts, and issues an adjudication recommendation (respecting already-recovered cases).

---

## Live Gemini AI vs. Deterministic Fallback

CampusTrace AI transparently labels every agent execution in the Investigation Room UI and JSON trace:

| Agent / Component | Live AI Mode (`GEMINI_API_KEY` Configured) | Deterministic Fallback Mode (No Key / API Unavailable) |
| :--- | :--- | :--- |
| **Vision Agent** | **Live Gemini AI** — sends raster images (`inlineData`) to `gemini-3.5-flash-lite` (with model fallback chain) for multimodal comparison. | **Deterministic Fallback** — inspects local file format, dimensions, aspect ratio, color tone, and visual tags. |
| **Matching Agent** | **Live Gemini AI** — blends Gemini semantic NLP assessment with local concept-cosine and attribute checks. | **Deterministic Fallback** — stemmed tokens, canonical synonym concept vectors, and color-conflict detection. |
| **Master Detective** | **Live Gemini AI** — synthesizes specialist findings via Gemini Adjudicator over deterministic weighted contributions. | **Deterministic Fallback** — rule-based weighted score synthesis and conflict flagging. |
| **Context Agent** | **Deterministic Fallback** (by design) | Campus zone coordinate graph (`CAMPUS_ZONES`) and timeline window bands. |
| **Verification Agent** | **Deterministic Fallback** (by design) | Server-side secret keyword/concept extraction and redacted question synthesis. |
| **Recovery Coordinator** | **Deterministic Fallback** (by design) | Custody desk routing and strict server-side handover gating. |

If an API request times out, hits quota limits, or no key is configured, the affected agent automatically falls back to deterministic execution without crashing the pipeline.

---

## Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack), React 19, TypeScript 5
- **Styling & Icons**: Tailwind CSS v4, `lucide-react`
- **Database**: Built-in Node.js SQLite (`node:sqlite` `DatabaseSync`)
- **AI Integration**: Server-side HTTPS calls to Google Gemini API (`x-goog-api-key` header) with optional OpenAI fallback and deterministic rule engines
- **Image Processing**: `sharp` (raster demo image generation) and local file-system upload serving (`/api/uploads/[filename]`)

---

## Local Setup

### Prerequisites
- **Node.js 24+** (required for built-in `node:sqlite`; tested on `v24.19.0`)
- **npm 11+**

### Installation & Configuration

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure environment variables (optional — needed only for Live Gemini AI):
   ```bash
   cp .env.example .env.local
   ```
   Edit `.env.local` and set `GEMINI_API_KEY` to your Google Gemini API key. Leave it unset to run completely in Deterministic Fallback mode.

3. Start the development server:
   ```bash
   npm run dev
   ```
   Or build and run in production mode:
   ```bash
   npm run build
   npm run start
   ```

4. Open [http://localhost:3000](http://localhost:3000).

> **Note for Windows folders containing `&`:** `package.json` invokes `next` and `eslint` directly via `node ./node_modules/...` so scripts execute reliably without `cmd.exe` shim parsing issues.

---

## Demo Workflow

1. **Dashboard (`/`)**: Inspect the seeded metrics (`6` Lost, `6` Found, `6` Potential Matches, `1` Recovered). Click **Reset Demo** anytime to restore the clean initial dataset.
2. **Matches (`/matches`)**: Review **Black Leather Bifold Wallet** (`LOST-101` ↔ `FOUND-201`) with its 5-dimension confidence breakdown.
3. **Investigation Room (`/investigations`)**: Click **Run 6-Agent Investigation** on `M-LOST-101-FOUND-201` to watch all 6 agents produce structured Input/Output cards and contribution weights. Switch the selector to `[Recovered] Silver MacBook Air` to inspect a closed historical audit.
4. **Recovery (`/recovery`)**: Select the Black Leather Wallet case. Confirm that handover is locked before verification, then answer the 3 private questions:
   - `Green mountain decal inside ID sleeve`
   - `Blue MetroLink transit pass and receipt 409`
   - `Main Library 2nd Floor`
   Click **Verify Ownership**, then click **Confirm Handover & Mark Recovered**.

---

## Security & Privacy Model

- **Server-Side API Keys**: `GEMINI_API_KEY` and `OPENAI_API_KEY` are read exclusively on the server (`src/lib/aiClient.ts`) and never exposed to client bundles or API responses. `.env.local` is excluded via `.gitignore`.
- **Private Secret Redaction**: `items.private_secret`, `items.reporter_contact`, and `verifications.expected_json` are stripped from all public endpoints (`/api/items`, `/api/matches`, `/api/investigations`, `/api/recovery`).
- **Verification-Gated Handover**: `PATCH /api/recovery/[matchId]/handover` rejects handover requests with `HTTP 403` unless `verifications.passed === 1` in SQLite.

---

## Known Limitations & Cloud Run Deployment Notes

- **Local SQLite (`data/campustrace.db`)**: Ideal for local development and single-instance hackathon demos, but **not persistent across Cloud Run revisions or multiple horizontal instances** because Cloud Run container filesystems are ephemeral and stateless. For production Cloud Run deployment, migrate `src/lib/db.ts` to a managed relational database such as **Cloud SQL for PostgreSQL** (or Cloud Firestore).
- **Local Upload Storage (`data/uploads/`)**: Uploaded item photos are written to local disk and served via `/api/uploads/[filename]`. On Cloud Run, local disk writes are lost when containers scale down or restart, and files are not shared across instances. For Cloud Run, replace `src/lib/uploads.ts` with **Google Cloud Storage (GCS)** signed URLs or bucket uploads.
- **No Campus SSO / Staff Auth**: Intentionally omitted for frictionless hackathon demonstration; a production campus deployment should add institutional SSO (e.g., SAML/OIDC) and role-based access control for custody desk staff.
