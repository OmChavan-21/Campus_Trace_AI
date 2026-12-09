<div align="center">

# CampusTrace AI

### The Lost & Found Detective — Multi-Agent Campus Investigation & Ownership Verification Platform

**Live Demo:** [https://campus-trace-ai.vercel.app/](https://campus-trace-ai.vercel.app/)

[![Live on Vercel](https://img.shields.io/badge/Hosted_on-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://campus-trace-ai.vercel.app/)
[![Next.js](https://img.shields.io/badge/Next.js-16.5-0F172A?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Node.js](https://img.shields.io/badge/Node.js-24_SQLite-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Gemini AI](https://img.shields.io/badge/Google_Gemini-Live_Vision_%26_NLP-4F46E5?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)

*Built for the **Lost & Found Detective** hackathon challenge — turning fragmented campus lost-and-found reports into explainable multi-agent investigations with zero-leak private ownership verification.*

</div>

---

## Why CampusTrace AI?

| Traditional Campus Lost & Found | CampusTrace AI |
| :--- | :--- |
| Static spreadsheets or bulletin boards with manual keyword searches | **Automatic 5-signal matching** across category, semantic concepts, images, campus zones, and time |
| No structured reasoning behind suggested matches | **Six-agent Investigation Room** exposing each agent's Input, Output, Status, Weight, and JSON trace |
| Risk of false claims when match details are shown publicly | **Redacted Verification Gate** — private secrets stay server-side; handover is blocked (`HTTP 403`) until ownership passes |
| Fragile AI demos that crash without API keys or quota | **Transparent Hybrid Execution** — `Live Gemini AI` when configured, automatic `Deterministic Fallback` otherwise |

---

## Screenshots

<!-- TODO: Capture and commit real application screenshots under docs/screenshots/ (e.g., dashboard.png, matches.png, investigation-room.png, recovery.png) and link them here. -->
> **TODO:** Real UI screenshots (Dashboard, Matches, Investigation Room, and Recovery) are pending capture. Visit the live deployment at [https://campus-trace-ai.vercel.app/](https://campus-trace-ai.vercel.app/) to inspect the interface interactively.

---

## Six-Agent Investigation Architecture

When an investigation runs (`POST /api/investigations`), [`orchestrator.ts`](src/lib/agents/orchestrator.ts) coordinates five specialist agents sequentially and feeds their structured JSON outputs into the **Master Detective** for final adjudication:

```mermaid
flowchart TD
    Intake["Lost & Found Intake (SQLite + Local Upload)"] --> Matcher["5-Signal Matching Engine (Category, Semantics, Vision, Campus Zone, Time)"]
    Matcher --> Orch["Multi-Agent Orchestrator"]

    Orch --> Vision["1. Vision Agent (Live Gemini Vision / Image Fingerprinter)"]
    Orch --> Semantic["2. Matching Agent (Live Gemini NLP / Concept Vectors)"]
    Orch --> Context["3. Context Agent (Campus Zone Graph & Chronology)"]
    Orch --> Verify["4. Verification Agent (Redacted Ownership Challenge Synthesizer)"]
    Orch --> Recovery["5. Recovery Coordinator (Custody Desk & Gate Controller)"]

    Vision --> Master["6. Master Detective (Weighted Synthesis, Conflict Detection & Verdict)"]
    Semantic --> Master
    Context --> Master
    Verify --> Master
    Recovery --> Master

    Master --> Gate{"Private Ownership Verification Passed?"}
    Gate -- "No (HTTP 403)" --> Blocked["Handover Locked - Awaiting Verification"]
    Gate -- "Yes" --> Handover["Verified Ready for Pickup - Handed Over"]
```

### Agent Roles & Transparency Matrix

| Agent | Responsibility | Live AI Mode (`GEMINI_API_KEY` Set) | Deterministic Fallback Mode |
| :--- | :--- | :--- | :--- |
| **Master Detective** | Coordinates all 5 specialists, reconciles conflicts, enforces policy | **Live Gemini AI** (`gemini-3.5-flash-lite` Adjudicator) | Rule-based weighted score synthesis & conflict detector |
| **Vision Agent** | Inspects uploaded raster photos (`PNG`, `JPG`, `WEBP`, `GIF`) for visual cues & discrepancies | **Live Gemini AI** (multimodal `inlineData` image analysis) | Local image metadata, dimensions, palette, and tag fingerprinter |
| **Matching Agent** | Compares item category, semantic meaning, and attributes beyond exact keywords | **Live Gemini AI** (semantic NLP blended with concept engine) | Stemmed tokens, canonical synonym concept cosine, and color-conflict checks |
| **Context Agent** | Evaluates campus building clusters, walk distance/minutes, and chronology | **Deterministic Fallback** *(by design)* | Campus zone coordinate graph (`CAMPUS_ZONES`) & time window bands |
| **Verification Agent** | Generates 2–3 private ownership challenge questions without leaking secrets | **Deterministic Fallback** *(by design)* | Server-side keyword/concept extraction from held-back ownership evidence |
| **Recovery Coordinator** | Assigns custody desk and gates physical handover until verification passes | **Deterministic Fallback** *(by design)* | Custody desk routing and server-side verification gate enforcement |

> Every agent card in the Investigation Room explicitly displays its **Execution Status**, **Mode Badge** (`Live Gemini AI` vs. `Deterministic Fallback`), **Agent Input**, **Agent Output**, **Weighted Contribution**, and inspectable JSON.

---

## Application Tour (6 Pages)

| Route | View | Key Capabilities |
| :--- | :--- | :--- |
| `/` | **Dashboard** | Live KPIs (Lost, Found, Potential Matches, Recovered), AI provider status, Priority Match Candidates, recent intake feed, and one-click **Reset Demo**. |
| `/report-lost` | **Report Lost** | Log missing items with campus location presets, date/time, image upload preview, and a server-only **Private Ownership Proof** field. |
| `/report-found` | **Report Found** | Log found desk items with image upload and a server-only **Private Held-Back Detail** used later to verify claimants. |
| `/matches` | **Matches** | Side-by-side candidate comparisons with 5-dimension score breakdown bars, explainable reasons, Active/Recovered filters, and triage-only policy banner. |
| `/investigations` | **Investigation Room** | Executes the 6-agent pipeline, separates **Active Investigations** from **Completed Recoveries (Historical)**, and provides raw JSON inspection. |
| `/recovery` | **Recovery** | Presents redacted ownership verification questions, grades answers privately server-side, unlocks custody release only after passing, and marks items recovered. |

---

## Interactive Live Demo Walkthrough

CampusTrace AI ships with a repeatable **12-item campus dataset** (6 lost, 6 found), including a **Black Leather Bifold Wallet** (`LOST-101`) lost at *Main Library (2nd Floor Reading Room)* and a matching **Black Bifold Leather Wallet** (`FOUND-201`) found at *Main Library Courtyard Entrance*, alongside an already-closed historical recovery (`M-LOST-105-FOUND-205` Silver MacBook Air).

1. **Dashboard (`/`)**: Confirm initial metrics (`6` Lost, `6` Found, `6` Potential Matches, `1` Recovered). Click **Reset Demo** anytime to restore this state.
2. **Matches (`/matches`)**: Inspect `M-LOST-101-FOUND-201` (`Black Leather Bifold Wallet`) and review its 5-factor score breakdown.
3. **Investigation Room (`/investigations`)**: Click **Run 6-Agent Investigation** on `M-LOST-101-FOUND-201` to view all six agent cards. Switch the selector to `[Recovered] Silver MacBook Air` to see how closed cases are rendered as historical audit records rather than pending pickups.
4. **Recovery (`/recovery`)**: Select the Black Leather Wallet case and confirm handover controls are locked prior to verification. Enter the claimant name and respond to the private ownership challenge questions using the private demo guide (or your own submitted item's private proof when testing newly created reports). Click **Verify Ownership** to unlock handover, then click **Confirm Handover & Mark Recovered**.

---

## Security & Privacy Guarantees

- **Zero Client Secret Exposure**: `GEMINI_API_KEY` and `OPENAI_API_KEY` are read exclusively on the server in [`src/lib/aiClient.ts`](src/lib/aiClient.ts). `.env.local` is excluded via [`.gitignore`](.gitignore) and [`.dockerignore`](.dockerignore).
- **Private Evidence Redaction**: Held-back `private_secret` values, `reporter_contact`, and expected verification keywords (`expected_json`) are stored strictly server-side and are never returned by `/api/items`, `/api/matches`, `/api/investigations`, or `/api/recovery`.
- **Server-Enforced Verification Gate**: `PATCH /api/recovery/[matchId]/handover` rejects handover requests with `HTTP 403` unless ownership verification has passed (`verifications.passed === 1` in SQLite).

---

## Tech Stack

- **Framework**: Next.js 16.5 (App Router, Turbopack), React 19, TypeScript 5
- **UI**: Tailwind CSS v4, `lucide-react`
- **Database**: Node.js 24 built-in SQLite (`node:sqlite` `DatabaseSync`)
- **AI**: Google Gemini API (`gemini-3.5-flash-lite` primary with model fallback chain over `x-goog-api-key`) + optional OpenAI fallback + deterministic engines
- **Assets & Uploads**: `sharp` (raster demo assets in `public/demo-images/`) and filesystem upload serving via `/api/uploads/[filename]`

---

## Hosting, Deployment & Known Limitations

### Current Live Hosting: Vercel

The live hackathon demo is hosted at **[https://campus-trace-ai.vercel.app/](https://campus-trace-ai.vercel.app/)** directly from this GitHub repository:

- **Runtime**: Node.js `24.x` (configured via `"engines": { "node": "24.x" }` in [`package.json`](package.json) for `node:sqlite`).
- **Environment Variables**: `GEMINI_API_KEY` is configured as a server-side environment variable in Vercel Project Settings (never committed to Git). Without it, the app runs in Deterministic Fallback mode.
- **Writable Storage Path**: When `process.env.VERCEL` is set, [`db.ts`](src/lib/db.ts) and [`uploads.ts`](src/lib/uploads.ts) store `campustrace.db` and uploaded files inside `os.tmpdir()/campustrace-data` (`/tmp/campustrace-data`) because Vercel's deployment bundle directory is read-only.

### Ephemeral Storage & Production Limitations

- **Non-Durable SQLite on Serverless**: Local SQLite in `/tmp` is **not durable** and **not shared across Vercel serverless function instances**. New reports, investigations, verification attempts, or handovers may reset on cold starts or differ across concurrent instances (while seeded demo data and `public/demo-images/` assets re-initialize automatically on each fresh instance).
- **Non-Durable Uploaded Files**: Runtime image uploads written to `/tmp/campustrace-data/uploads` are ephemeral and instance-local, so uploaded images are not guaranteed to persist or resolve across separate serverless invocations.
- **Production Migration Needed**: Before using CampusTrace AI in production beyond a hackathon demo, migrate [`src/lib/db.ts`](src/lib/db.ts) to a persistent managed database (e.g., **PostgreSQL**, **Cloud SQL**, or **Firestore**) and migrate [`src/lib/uploads.ts`](src/lib/uploads.ts) to durable object storage (e.g., **Vercel Blob**, **Google Cloud Storage**, or **Amazon S3**).
- **No Campus Authentication**: Login and staff RBAC are intentionally omitted for frictionless hackathon demonstration; a production campus deployment should add institutional SSO (SAML/OIDC) and custody-desk role authorization.

### Optional Alternative: Self-Hosted Docker / Cloud Run

A [`Dockerfile`](Dockerfile) (`node:24-slim`) and [`.dockerignore`](.dockerignore) are also included for optional self-hosted container or single-instance Google Cloud Run (`--max-instances 1`) deployments, though this is **not** the active live hosting method. Note that container local storage (`/app/data/`) is likewise ephemeral across container restarts unless backed by external database and object storage.

---

## Local Setup

### Prerequisites
- **Node.js 24+** (required for built-in `node:sqlite`; tested on `v24.19.0`)
- **npm 11+**

### Quickstart

```bash
# 1. Install dependencies
npm install

# 2. Optional: enable Live Gemini AI (omit to run in Deterministic Fallback mode)
cp .env.example .env.local
# Edit .env.local and add your GEMINI_API_KEY

# 3. Start the development server
npm run dev
```

Or run the production build locally:

```bash
npm run build
npm run start
```

Open [http://localhost:3000](http://localhost:3000).

> **Note for Windows directories containing `&`:** `package.json` invokes `next` and `eslint` directly via `node ./node_modules/...` so scripts execute reliably without `cmd.exe` shim parsing issues.

---

## Project Structure

```text
├── .env.example               # Safe environment variable template
├── .dockerignore              # Optional container build exclusions
├── Dockerfile                 # Optional multi-stage Node 24 container configuration
├── next.config.ts             # Externalizes node:sqlite & configures Tailwind Turbopack
├── package.json               # Node 24 engine config & Next.js scripts
├── public/demo-images/        # Static raster PNG & SVG assets for the 12 seeded items
└── src/
    ├── app/
    │   ├── page.tsx           # Dashboard (KPIs, Reset Demo, Priority Matches, Intake)
    │   ├── report-lost/       # Lost item intake page
    │   ├── report-found/      # Found item intake page
    │   ├── matches/           # Explainable match scoring & breakdown page
    │   ├── investigations/    # Six-agent Investigation Room
    │   ├── recovery/          # Private ownership verification & handover center
    │   └── api/               # REST routes (items, matches, investigations, recovery, uploads, demo reset)
    ├── components/            # AppShell, Badges, ReportForm
    └── lib/
        ├── agents/            # orchestrator + 6 specialized agent modules
        ├── aiClient.ts        # Server-side Gemini / OpenAI client with fallback chain
        ├── campusLocations.ts # Campus zone coordinates, clusters, & custody desks
        ├── db.ts              # node:sqlite schema, seeding, redaction, & queries
        ├── matching.ts        # Hybrid semantic, attribute, time, & image scoring
        ├── seedData.ts        # 12 realistic campus demo reports
        └── uploads.ts         # Local upload storage & deterministic image fingerprinter
```
