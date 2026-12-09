<div align="center">

# CampusTrace AI

### The Lost & Found Detective — Multi-Agent Campus Investigation & Ownership Verification Platform

[![Next.js](https://img.shields.io/badge/Next.js-16.5-0F172A?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Node.js](https://img.shields.io/badge/Node.js-24_SQLite-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Gemini AI](https://img.shields.io/badge/Google_Gemini-Live_Vision_%26_NLP-4F46E5?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![Cloud Run](https://img.shields.io/badge/Google_Cloud_Run-Ready-4285F4?style=for-the-badge&logo=googlecloud&logoColor=white)](https://cloud.google.com/run)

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

## Six-Agent Investigation Architecture

When an investigation runs (`POST /api/investigations`), [`orchestrator.ts`](src/lib/agents/orchestrator.ts) coordinates five specialist agents sequentially and feeds their structured JSON outputs into the **Master Detective** for final adjudication:

```mermaid
flowchart TD
    Intake["Lost & Found Intake\n(SQLite + Local Image Upload)"] --> Matcher["5-Signal Matching Engine\n(Category · Semantics · Vision · Campus Zone · Time)"]
    Matcher --> Orch["Multi-Agent Orchestrator"]

    Orch --> Vision["1. Vision Agent\nLive Gemini Vision / Image Fingerprinter"]
    Orch --> Semantic["2. Matching Agent\nLive Gemini NLP / Concept Vectors"]
    Orch --> Context["3. Context Agent\nCampus Zone Graph & Chronology"]
    Orch --> Verify["4. Verification Agent\nRedacted Ownership Challenge Synthesizer"]
    Orch --> Recovery["5. Recovery Coordinator\nCustody Desk & Gate Controller"]

    Vision --> Master["6. Master Detective\nWeighted Synthesis, Conflict Detection & Verdict"]
    Semantic --> Master
    Context --> Master
    Verify --> Master
    Recovery --> Master

    Master --> Gate{"Private Ownership\nVerification Passed?"}
    Gate -- "No (HTTP 403)" --> Blocked["Handover Locked\nAwaiting Verification"]
    Gate -- "Yes" --> Handover["Verified · Ready for Pickup\n→ Handed Over / Recovered"]
```

### Agent Roles & Transparency Matrix

| Agent | Responsibility | Live AI Mode (`GEMINI_API_KEY` Set) | Deterministic Fallback Mode |
| :--- | :--- | :--- | :--- |
| **Master Detective** | Coordinates all 5 specialists, reconciles conflicts, enforces policy | **Live Gemini AI** (`gemini-3.5-flash-lite` Adjudicator) | Rule-based weighted score synthesis & conflict detector |
| **Vision Agent** | Inspects uploaded raster photos (`PNG`, `JPG`, `WEBP`, `GIF`) for visual cues & discrepancies | **Live Gemini AI** (multimodal `inlineData` image analysis) | Local image metadata, dimensions, palette, and tag fingerprinter |
| **Matching Agent** | Compares item category, semantic meaning, and attributes beyond exact keywords | **Live Gemini AI** (semantic NLP blended with concept engine) | Stemmed tokens, canonical synonym concept cosine, and color-conflict checks |
| **Context Agent** | Evaluates campus building clusters, walk distance/minutes, and chronology | **Deterministic Fallback** *(by design)* | Campus zone coordinate graph (`CAMPUS_ZONES`) & time window bands |
| **Verification Agent** | Generates 2–3 private ownership challenge questions without leaking secrets | **Deterministic Fallback** *(by design)* | Server-side keyword/concept extraction from held-back `private_secret` |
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
4. **Recovery (`/recovery`)**: Select the Black Leather Wallet case. Confirm handover controls are locked, then answer the three private questions:
   - `Green mountain decal inside ID sleeve`
   - `Blue MetroLink transit pass and receipt 409`
   - `Main Library 2nd Floor`
   Click **Verify Ownership** → unlocks handover → click **Confirm Handover & Mark Recovered**.

---

## Security & Privacy Guarantees

- **Zero Client Secret Exposure**: `GEMINI_API_KEY` and `OPENAI_API_KEY` are read exclusively on the server in [`src/lib/aiClient.ts`](src/lib/aiClient.ts). `.env.local` is excluded via `.gitignore` and `.dockerignore`.
- **Private Evidence Redaction**: `items.private_secret`, `items.reporter_contact`, and `verifications.expected_json` are never returned by `/api/items`, `/api/matches`, `/api/investigations`, or `/api/recovery`.
- **Server-Enforced Verification Gate**: `PATCH /api/recovery/[matchId]/handover` rejects handover requests with `HTTP 403` unless `verifications.passed === 1` in SQLite.

---

## Tech Stack

- **Framework**: Next.js 16.5 (App Router, Turbopack), React 19, TypeScript 5
- **UI**: Tailwind CSS v4, `lucide-react`
- **Database**: Node.js 24 built-in SQLite (`node:sqlite` `DatabaseSync`)
- **AI**: Google Gemini API (`gemini-3.5-flash-lite` primary with model fallback chain over `x-goog-api-key`) + optional OpenAI fallback + deterministic engines
- **Assets & Uploads**: `sharp` (raster demo assets in `public/demo-images/`) and disk upload serving via `/api/uploads/[filename]`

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
├── Dockerfile                 # Multi-stage Node 24 Cloud Run production container
├── .dockerignore              # Excludes .env*, data/, *.db*, node_modules/, .next/
├── .env.example               # Safe environment variable template
├── next.config.ts             # Externalizes node:sqlite & configures Tailwind Turbopack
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

---

## Known Limitations & Google Cloud Run Deployment

### Container Configuration
- **[`Dockerfile`](Dockerfile) (`node:24-slim`)**: Multi-stage build using Node 24 (`node:sqlite`), non-root `nextjs` runtime user (`uid 1001`), writable `/app/data/uploads`, and `next start -H 0.0.0.0` listening on Cloud Run's injected `PORT` (`8080`).
- **[`.dockerignore`](.dockerignore)**: Excludes `.env*` (including `.env.local`), `data/`, `*.db*`, `node_modules/`, `.next/`, and `.git` from the build context.
- **Runtime Secrets**: Pass `GEMINI_API_KEY` via Cloud Run Secret Manager or runtime environment variables (`--set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest`).
- **Demo Seeding**: On container cold start, `src/lib/db.ts` initializes `/app/data/campustrace.db` and seeds the 12 campus items using `public/demo-images/`.

### Recommended Hackathon-Demo Deploy Command
Use `--max-instances 1` so every request during a live demo hits the same container's SQLite database and uploaded images:

```bash
gcloud run deploy campustrace-ai \
  --source . \
  --region us-central1 \
  --allow-unauthenticated \
  --max-instances 1 \
  --memory 1Gi \
  --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest
```

### Persistence & Production Roadmap
- **Local SQLite (`data/campustrace.db`)**: On Cloud Run, `/app/data/` lives on an ephemeral in-memory filesystem (`tmpfs`). Runtime reports, investigations, and handovers reset to the seeded 12 items on cold starts or new revisions, and are not shared across instances if `max-instances > 1`. For multi-instance production, migrate `src/lib/db.ts` to **Cloud SQL (PostgreSQL)** or **Cloud Firestore**.
- **Local Upload Storage (`data/uploads/`)**: Uploaded images are stored in ephemeral container RAM (`/app/data/uploads/`). For multi-instance production, store uploads in **Google Cloud Storage (GCS)**.
- **Institutional Auth**: Omitted for frictionless hackathon demonstration; a campus production rollout should add university SSO (SAML/OIDC) and role-based access control for custody desk staff.
