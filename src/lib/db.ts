import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { resolveCampusZone } from "./campusLocations";
import { getAIConfigStatus } from "./aiClient";
import { evaluateMatchPair } from "./matching";
import { DEMO_SEED_ITEMS } from "./seedData";
import {
  buildVerificationChallenges,
  gradeVerificationSubmission,
} from "./agents/verificationAgent";
import type {
  AgentResult,
  DashboardSummary,
  HandoverStatus,
  InvestigationRecord,
  ItemCategory,
  ItemRecord,
  MatchRecord,
  MatchStatus,
  MatchWithItems,
  PublicItem,
  RecoveryCasePublic,
  ReportType,
  ScoreBreakdown,
  VerificationQuestionInternal,
  VerificationQuestionPublic,
} from "./types";

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "campustrace-data")
  : path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "campustrace.db");

declare global {
  var __campusTraceDb: DatabaseSync | undefined;
  var __campusTraceInitialized: boolean | undefined;
}

function getRawDb(): DatabaseSync {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!globalThis.__campusTraceDb) {
    globalThis.__campusTraceDb = new DatabaseSync(DB_PATH);
    globalThis.__campusTraceDb.exec("PRAGMA journal_mode = WAL;");
    globalThis.__campusTraceDb.exec("PRAGMA foreign_keys = ON;");
  }

  if (!globalThis.__campusTraceInitialized) {
    initializeSchema(globalThis.__campusTraceDb);
    globalThis.__campusTraceInitialized = true;
  }

  return globalThis.__campusTraceDb;
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY,
      report_type TEXT NOT NULL CHECK(report_type IN ('lost', 'found')),
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      location TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      image_url TEXT,
      reporter_name TEXT NOT NULL,
      reporter_contact TEXT NOT NULL,
      private_secret TEXT,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'matched', 'recovered')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      lost_item_id TEXT NOT NULL,
      found_item_id TEXT NOT NULL,
      confidence_score INTEGER NOT NULL,
      score_breakdown_json TEXT NOT NULL,
      reasons_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'potential',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(lost_item_id, found_item_id),
      FOREIGN KEY(lost_item_id) REFERENCES items(id) ON DELETE CASCADE,
      FOREIGN KEY(found_item_id) REFERENCES items(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS investigations (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL,
      overall_confidence INTEGER NOT NULL,
      recommendation TEXT NOT NULL,
      orchestration_mode TEXT NOT NULL,
      agents_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(match_id) REFERENCES matches(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS verifications (
      match_id TEXT PRIMARY KEY,
      questions_json TEXT NOT NULL,
      expected_json TEXT NOT NULL,
      claimant_name TEXT,
      submitted_answers_json TEXT,
      passed INTEGER NOT NULL DEFAULT 0,
      feedback TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      handover_status TEXT NOT NULL DEFAULT 'awaiting_verification',
      custody_location TEXT NOT NULL,
      notes TEXT,
      verified_at TEXT,
      handed_over_at TEXT,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(match_id) REFERENCES matches(id) ON DELETE CASCADE
    );
  `);

  const row = db.prepare("SELECT COUNT(*) as cnt FROM items").get() as { cnt: number };
  if (row.cnt === 0) {
    seedDemoRows(db);
  }
}

function seedDemoRows(db: DatabaseSync): void {
  const insertItem = db.prepare(`
    INSERT INTO items (
      id, report_type, title, category, description, location,
      occurred_at, image_url, reporter_name, reporter_contact,
      private_secret, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const item of DEMO_SEED_ITEMS) {
    insertItem.run(
      item.id,
      item.report_type,
      item.title,
      item.category,
      item.description,
      item.location,
      item.occurred_at,
      item.image_url,
      item.reporter_name,
      item.reporter_contact,
      item.private_secret,
      item.status === "recovered" ? "matched" : item.status,
      item.created_at
    );
  }

  recomputeMatchesInternal(db);

  // Pre-seed completed verification & recovery for MacBook Air (LOST-105 + FOUND-205)
  const macMatch = db
    .prepare(
      "SELECT id FROM matches WHERE lost_item_id = 'LOST-105' AND found_item_id = 'FOUND-205'"
    )
    .get() as { id: string } | undefined;

  if (macMatch) {
    const now = "2026-12-06T19:15:00.000Z";
    db.prepare(
      `UPDATE items SET status = 'recovered' WHERE id IN ('LOST-105', 'FOUND-205')`
    ).run();
    db.prepare(
      `UPDATE matches SET status = 'recovered', updated_at = ? WHERE id = ?`
    ).run(now, macMatch.id);
    db.prepare(
      `UPDATE verifications
       SET claimant_name = ?,
           passed = 1,
           feedback = ?,
           attempts = 1,
           handover_status = 'handed_over',
           custody_location = 'Engineering Hall Room 102 Admin Office',
           notes = 'Campus ID verified in person; laptop and USB-C hub handed over to Liam O''Connor.',
           verified_at = ?,
           handed_over_at = ?,
           updated_at = ?
       WHERE match_id = ?`
    ).run(
      "Liam O'Connor",
      "Ownership verified (3/3 challenge checks matched private evidence). Handover completed.",
      "2026-12-06T18:55:00.000Z",
      now,
      now,
      macMatch.id
    );
  }

  // Pre-seed one investigation on AirPods Pro (LOST-102 + FOUND-202) so Investigation Room has an example right away
  // while leaving Black Leather Bifold Wallet (LOST-101 + FOUND-201) ready to investigate live!
  const airpodsMatch = db
    .prepare(
      "SELECT id FROM matches WHERE lost_item_id = 'LOST-102' AND found_item_id = 'FOUND-202'"
    )
    .get() as { id: string } | undefined;

  if (airpodsMatch) {
    const lost = db
      .prepare("SELECT * FROM items WHERE id = 'LOST-102'")
      .get() as unknown as ItemRecord;
    const found = db
      .prepare("SELECT * FROM items WHERE id = 'FOUND-202'")
      .get() as unknown as ItemRecord;
    const { publicQuestions } = buildVerificationChallenges(lost, found);
    const ts = "2026-12-08T13:40:00.000Z";

    const seededAgents: AgentResult[] = [
      {
        agentKey: "master_detective",
        agentName: "Master Detective",
        role: "Lead Case Orchestrator & Adjudicator",
        mode: "deterministic-fallback",
        providerLabel: "Deterministic Orchestrator (Multi-Agent Rule Synthesizer)",
        status: "completed",
        durationMs: 3,
        confidence: 92,
        input: {
          specialistAgentsConsulted: 5,
          visionConfidence: 88,
          matchingConfidence: 91,
          contextConfidence: 95,
          verificationQuestions: publicQuestions.length,
          verificationGateCleared: false,
        },
        output: {
          overallConfidence: 92,
          verdict: "high_priority_match",
          conflictsDetected: 0,
          custodyDesk: "Student Union Information & Lost-and-Found Desk",
          nextAction: "Require private ownership verification",
        },
        contribution: {
          roleInDecision:
            "Coordinates all 5 specialists, resolves cross-agent conflicts, and issues final triage verdict.",
          weightPercent: 100,
          scoreImpact: 92,
          signal: "positive",
        },
        summary:
          "High-priority match (92%). Route to Recovery page for mandatory private ownership verification before handover.",
        reasoning: [
          "Coordinated 5 specialist agents for LOST-102 vs FOUND-202.",
          "Weighted score contributions: Matching (+42 pts, 46%) + Context (+34 pts, 36%) + Vision (+16 pts, 18%) = 92%.",
          "Policy check: Investigation confidence guides triage only and never replaces private ownership verification.",
        ],
        data: {
          overallConfidence: 92,
          verdict: "high_priority_match",
          crossAgentConflicts: [],
        },
        timestamp: ts,
      },
      {
        agentKey: "vision_agent",
        agentName: "Vision Agent",
        role: "Visual Evidence & Image Inspector",
        mode: "deterministic-fallback",
        providerLabel: "Deterministic Fallback (Local Image Fingerprinter)",
        status: "completed",
        durationMs: 6,
        confidence: 88,
        input: {
          lostImageUrl: lost.image_url,
          foundImageUrl: found.image_url,
          aiVisionConfigured: false,
        },
        output: {
          visualSimilarityScore: 88,
          sharedPalette: ["navy/dark-blue"],
          sharedVisualTags: ["earbuds-case", "carabiner", "navy", "silicone"],
          visionApiUsed: false,
        },
        contribution: {
          roleInDecision: "Contributes visual similarity signal alongside text and campus context.",
          weightPercent: 18,
          scoreImpact: 16,
          signal: "positive",
        },
        summary:
          "Deterministic visual inspection scored 88% visual alignment across uploaded navy silicone AirPods case illustrations.",
        reasoning: [
          "Lost report image inspected (PNG, 400x300px, dominant tones: navy/dark-blue).",
          "Found report image inspected (PNG, 400x300px, dominant tones: navy/dark-blue).",
          "Visual comparison shows matching color tone (navy/dark-blue) and shared visual features (earbuds-case, carabiner).",
        ],
        data: { visualSimilarityScore: 88, visionApiUsed: false },
        timestamp: ts,
      },
      {
        agentKey: "matching_agent",
        agentName: "Matching Agent",
        role: "Semantic & Attribute Comparator",
        mode: "deterministic-fallback",
        providerLabel: "Deterministic Fallback (Semantic Concept & Attribute Engine)",
        status: "completed",
        durationMs: 4,
        confidence: 91,
        input: {
          lostCategory: lost.category,
          lostTitle: lost.title,
          foundCategory: found.category,
          foundTitle: found.title,
        },
        output: {
          categoryMatch: true,
          semanticScore: 88,
          matchedConcepts: ["earbuds", "sleeve", "navy_blue", "silicone", "clip"],
          conflicts: [],
        },
        contribution: {
          roleInDecision: "Primary semantic text, category, and attribute comparator.",
          weightPercent: 46,
          scoreImpact: 42,
          signal: "positive",
        },
        summary:
          'Strong semantic & attribute alignment (91%) between "Apple AirPods Pro (2nd Gen) in Navy Case" and "AirPods Pro Charging Case (Blue Silicone Cover)".',
        reasoning: [
          'Both reports share exact category "Electronics".',
          "Semantic concepts aligned: earbuds, sleeve, navy_blue, silicone, clip.",
        ],
        data: { categoryMatch: true, textSimilarityScore: 88 },
        timestamp: ts,
      },
      {
        agentKey: "context_agent",
        agentName: "Context Agent",
        role: "Spatiotemporal & Campus Geography Analyst",
        mode: "deterministic-fallback",
        providerLabel: "Deterministic Fallback (Campus Zone & Timeline Graph)",
        status: "completed",
        durationMs: 3,
        confidence: 95,
        input: {
          lostLocation: lost.location,
          lostOccurredAt: lost.occurred_at,
          foundLocation: found.location,
          foundOccurredAt: found.occurred_at,
        },
        output: {
          locationScore: 94,
          timeScore: 99,
          relationshipLabel: "Same Building / Zone",
          distanceMeters: 35,
          windowBand: "Immediate (<1h)",
          chronologyValid: true,
        },
        contribution: {
          roleInDecision: "Validates campus spatial proximity and loss-to-found chronology.",
          weightPercent: 36,
          scoreImpact: 34,
          signal: "positive",
        },
        summary:
          "High spatiotemporal plausibility (95%): Same Building / Zone and Immediate (<1h) chronology.",
        reasoning: [
          "Both locations map to Student Union (~35m, <1 min walk).",
          "Found 40 min after reported loss — immediate chronological alignment.",
        ],
        data: { locationScore: 94, timeScore: 99, distanceMeters: 35 },
        timestamp: ts,
      },
      {
        agentKey: "verification_agent",
        agentName: "Verification Agent",
        role: "Private Ownership Challenge Generator",
        mode: "deterministic-fallback",
        providerLabel: "Deterministic Fallback (Redacted Challenge Synthesizer)",
        status: "completed",
        durationMs: 3,
        confidence: 95,
        input: {
          hasLostPrivateSecret: true,
          hasFoundPrivateSecret: true,
          itemCategory: lost.category,
          privacyRedactionEnabled: true,
        },
        output: {
          questionCount: publicQuestions.length,
          usesPrivateSecret: true,
          secretsExposedPublicly: false,
        },
        contribution: {
          kind: "gate",
          label: "Security Gate · Non-scoring",
          roleInDecision: "Builds private verification gate to protect against false claims.",
          weightPercent: 0,
          scoreImpact: 0,
          signal: "gate",
        },
        summary: `Prepared ${publicQuestions.length} private ownership challenge questions with zero secret leakage.`,
        reasoning: [
          "Private distinguishing details detected on file; synthesized non-leaking challenge prompts.",
          "Security policy enforced: match confidence score alone never authorizes handover.",
        ],
        data: { questionCount: publicQuestions.length, privacyGuardActive: true, publicQuestions },
        timestamp: ts,
      },
      {
        agentKey: "recovery_coordinator",
        agentName: "Recovery Coordinator",
        role: "Custody & Handover Workflow Manager",
        mode: "deterministic-fallback",
        providerLabel: "Deterministic Fallback (Custody Gate Controller)",
        status: "completed",
        durationMs: 2,
        confidence: 85,
        input: {
          recommendedCustodyDesk: "Student Union Information & Lost-and-Found Desk",
          verificationPassed: false,
          currentHandoverStatus: "awaiting_verification",
        },
        output: {
          handoverStatus: "awaiting_verification",
          custodyLocation: "Student Union Information & Lost-and-Found Desk",
          verificationGateCleared: false,
        },
        contribution: {
          kind: "gate",
          label: "Gate Locked · Verification Required",
          roleInDecision: "Enforces mandatory ownership verification gate before custody release.",
          weightPercent: 0,
          scoreImpact: 0,
          signal: "gate",
        },
        summary:
          "Handover queued at Student Union Information & Lost-and-Found Desk; awaiting mandatory private ownership verification.",
        reasoning: [
          "Custody desk assigned: Student Union Information & Lost-and-Found Desk",
          "Verification gate LOCKED — handover blocked until private ownership verification passes.",
        ],
        data: {
          handoverStatus: "awaiting_verification",
          custodyLocation: "Student Union Information & Lost-and-Found Desk",
          verificationGateCleared: false,
        },
        timestamp: ts,
      },
    ];

    db.prepare(
      `INSERT INTO investigations (id, match_id, overall_confidence, recommendation, orchestration_mode, agents_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      "INV-SEED-102",
      airpodsMatch.id,
      92,
      "High-priority match (92%). Route to Recovery page for mandatory private ownership verification before handover.",
      "deterministic-fallback",
      JSON.stringify(seededAgents),
      ts
    );

    db.prepare(
      `UPDATE matches SET status = 'awaiting_verification', updated_at = ? WHERE id = ?`
    ).run(ts, airpodsMatch.id);
  }

  // Pre-seed historical investigation record for the already-recovered MacBook Air (M-LOST-105-FOUND-205)
  if (macMatch) {
    const lostMac = db
      .prepare("SELECT * FROM items WHERE id = 'LOST-105'")
      .get() as unknown as ItemRecord;
    const foundMac = db
      .prepare("SELECT * FROM items WHERE id = 'FOUND-205'")
      .get() as unknown as ItemRecord;
    const { publicQuestions: macQuestions } = buildVerificationChallenges(
      lostMac,
      foundMac
    );
    const tsMac = "2026-12-06T18:50:00.000Z";
    const deskMac = "Engineering Hall Room 102 Admin Office";

    const macAgents: AgentResult[] = [
      {
        agentKey: "master_detective",
        agentName: "Master Detective",
        role: "Lead Case Orchestrator & Adjudicator",
        mode: "deterministic-fallback",
        providerLabel: "Deterministic Orchestrator (Multi-Agent Rule Synthesizer)",
        status: "completed",
        durationMs: 3,
        confidence: 96,
        input: {
          specialistAgentsConsulted: 5,
          visionConfidence: 90,
          matchingConfidence: 95,
          contextConfidence: 98,
          verificationQuestions: macQuestions.length,
          verificationGateCleared: true,
        },
        output: {
          overallConfidence: 96,
          verdict: "high_priority_match",
          conflictsDetected: 0,
          custodyDesk: deskMac,
          nextAction: "Closed · Already handed over",
        },
        contribution: {
          kind: "orchestrator",
          label: "Historical Audit · 100%",
          roleInDecision: "Audits historical specialist findings for an already-recovered case.",
          weightPercent: 100,
          scoreImpact: 96,
          signal: "positive",
        },
        summary: `Completed Recovery (96%): Ownership was verified and the item has already been handed over at ${deskMac}. Historical audit only — no pickup pending.`,
        reasoning: [
          "Synthesized historical outputs from 5 specialist agents for LOST-105 vs FOUND-205.",
          "Weighted score contributions: Matching (+44 pts, 46%) + Context (+35 pts, 36%) + Vision (+16 pts, 18%) = 96%.",
          `Recovery Coordinator confirmed this case is CLOSED (already handed over at ${deskMac}).`,
        ],
        data: {
          overallConfidence: 96,
          verdict: "high_priority_match",
          crossAgentConflicts: [],
        },
        timestamp: tsMac,
      },
      {
        agentKey: "vision_agent",
        agentName: "Vision Agent",
        role: "Visual Evidence & Image Inspector",
        mode: "deterministic-fallback",
        providerLabel: "Deterministic Fallback (Local Image Fingerprinter)",
        status: "completed",
        durationMs: 5,
        confidence: 90,
        input: {
          lostImageUrl: lostMac.image_url,
          foundImageUrl: foundMac.image_url,
          aiVisionConfigured: false,
        },
        output: {
          visualSimilarityScore: 90,
          sharedPalette: ["silver/grey"],
          sharedVisualTags: ["laptop", "macbook", "silver", "sleeve"],
          visionApiUsed: false,
        },
        contribution: {
          kind: "scoring",
          roleInDecision: "Contributes visual similarity signal alongside text and campus context.",
          weightPercent: 18,
          scoreImpact: 16,
          signal: "positive",
        },
        summary:
          "Deterministic visual inspection scored 90% visual alignment across silver MacBook Air sleeve illustrations.",
        reasoning: [
          "Lost and found reference images share silver/grey tones and laptop/sleeve tags.",
        ],
        data: { visualSimilarityScore: 90, visionApiUsed: false },
        timestamp: tsMac,
      },
      {
        agentKey: "matching_agent",
        agentName: "Matching Agent",
        role: "Semantic & Attribute Comparator",
        mode: "deterministic-fallback",
        providerLabel: "Deterministic Fallback (Semantic Concept & Attribute Engine)",
        status: "completed",
        durationMs: 4,
        confidence: 95,
        input: {
          lostCategory: lostMac.category,
          lostTitle: lostMac.title,
          foundCategory: foundMac.category,
          foundTitle: foundMac.title,
        },
        output: {
          categoryMatch: true,
          semanticScore: 93,
          matchedConcepts: ["laptop", "silver_grey", "sleeve"],
          conflicts: [],
        },
        contribution: {
          kind: "scoring",
          roleInDecision: "Primary semantic text, category, and attribute comparator.",
          weightPercent: 46,
          scoreImpact: 44,
          signal: "positive",
        },
        summary:
          'Strong semantic & attribute alignment (95%) between "Silver MacBook Air 13\\" in Charcoal Sleeve" and "Silver MacBook Air in Grey Felt Sleeve".',
        reasoning: [
          'Both reports share exact category "Electronics".',
          "Semantic concepts aligned: laptop, silver_grey, sleeve.",
        ],
        data: { categoryMatch: true, textSimilarityScore: 93 },
        timestamp: tsMac,
      },
      {
        agentKey: "context_agent",
        agentName: "Context Agent",
        role: "Spatiotemporal & Campus Geography Analyst",
        mode: "deterministic-fallback",
        providerLabel: "Deterministic Fallback (Campus Zone & Timeline Graph)",
        status: "completed",
        durationMs: 3,
        confidence: 98,
        input: {
          lostLocation: lostMac.location,
          lostOccurredAt: lostMac.occurred_at,
          foundLocation: foundMac.location,
          foundOccurredAt: foundMac.occurred_at,
        },
        output: {
          locationScore: 100,
          timeScore: 95,
          relationshipLabel: "Exact Location",
          distanceMeters: 0,
          windowBand: "Short Window (1–4h)",
          chronologyValid: true,
        },
        contribution: {
          kind: "scoring",
          roleInDecision: "Validates campus spatial proximity and loss-to-found chronology.",
          weightPercent: 36,
          scoreImpact: 35,
          signal: "positive",
        },
        summary:
          "High spatiotemporal plausibility (98%): Exact Location and Short Window (1–4h) chronology.",
        reasoning: [
          "Exact match on Engineering Hall Lab 204 (0m separation).",
          "Found 1.3h after reported loss — tight same-session recovery window.",
        ],
        data: { locationScore: 100, timeScore: 95, distanceMeters: 0 },
        timestamp: tsMac,
      },
      {
        agentKey: "verification_agent",
        agentName: "Verification Agent",
        role: "Private Ownership Challenge Generator",
        mode: "deterministic-fallback",
        providerLabel: "Deterministic Fallback (Redacted Challenge Synthesizer)",
        status: "completed",
        durationMs: 3,
        confidence: 95,
        input: {
          hasLostPrivateSecret: true,
          hasFoundPrivateSecret: true,
          itemCategory: lostMac.category,
          privacyRedactionEnabled: true,
        },
        output: {
          questionCount: macQuestions.length,
          usesPrivateSecret: true,
          secretsExposedPublicly: false,
        },
        contribution: {
          kind: "gate",
          label: "Security Gate · Non-scoring",
          roleInDecision: "Built private verification gate that verified claimant ownership.",
          weightPercent: 0,
          scoreImpact: 0,
          signal: "gate",
        },
        summary: `Prepared ${macQuestions.length} private ownership challenge questions with zero secret leakage.`,
        reasoning: [
          "Private distinguishing details detected on file; synthesized non-leaking challenge prompts.",
          "Verification passed prior to physical handover.",
        ],
        data: {
          questionCount: macQuestions.length,
          privacyGuardActive: true,
          publicQuestions: macQuestions,
        },
        timestamp: tsMac,
      },
      {
        agentKey: "recovery_coordinator",
        agentName: "Recovery Coordinator",
        role: "Custody & Handover Workflow Manager",
        mode: "deterministic-fallback",
        providerLabel: "Deterministic Fallback (Custody Gate Controller)",
        status: "completed",
        durationMs: 2,
        confidence: 100,
        input: {
          recommendedCustodyDesk: deskMac,
          verificationPassed: true,
          currentHandoverStatus: "handed_over",
        },
        output: {
          handoverStatus: "handed_over",
          custodyLocation: deskMac,
          verificationGateCleared: true,
          alreadyRecovered: true,
        },
        contribution: {
          kind: "workflow",
          label: "Completed Handover · Closed",
          roleInDecision: "Confirmed historical handover; case is already recovered and closed.",
          weightPercent: 0,
          scoreImpact: 0,
          signal: "positive",
        },
        summary: `Case closed: item already verified and handed over via ${deskMac}.`,
        reasoning: [
          `Custody desk on record: ${deskMac}`,
          "Recovery COMPLETED — ownership verified and item already handed over (handover finalized and archived).",
        ],
        data: {
          handoverStatus: "handed_over",
          custodyLocation: deskMac,
          verificationGateCleared: true,
          alreadyRecovered: true,
        },
        timestamp: tsMac,
      },
    ];

    db.prepare(
      `INSERT INTO investigations (id, match_id, overall_confidence, recommendation, orchestration_mode, agents_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      "INV-SEED-105",
      macMatch.id,
      96,
      `Completed Recovery (96%): Ownership was verified and the item has already been handed over at ${deskMac}. Historical audit only — no pickup pending.`,
      "deterministic-fallback",
      JSON.stringify(macAgents),
      tsMac
    );
  }
}

export function toPublicItem(row: ItemRecord): PublicItem {
  return {
    id: row.id,
    report_type: row.report_type,
    title: row.title,
    category: row.category,
    description: row.description,
    location: row.location,
    occurred_at: row.occurred_at,
    image_url: row.image_url,
    reporter_name: row.reporter_name,
    status: row.status,
    created_at: row.created_at,
    has_private_secret: Boolean(row.private_secret && row.private_secret.trim().length > 0),
  };
}

export function listPublicItems(reportType?: ReportType): PublicItem[] {
  const db = getRawDb();
  const rows = reportType
    ? (db
        .prepare("SELECT * FROM items WHERE report_type = ? ORDER BY created_at DESC")
        .all(reportType) as unknown as ItemRecord[])
    : (db
        .prepare("SELECT * FROM items ORDER BY created_at DESC")
        .all() as unknown as ItemRecord[]);
  return rows.map(toPublicItem);
}

export function getItemByIdRaw(id: string): ItemRecord | null {
  const db = getRawDb();
  const row = db
    .prepare("SELECT * FROM items WHERE id = ?")
    .get(id) as unknown as ItemRecord | undefined;
  return row ?? null;
}

export function createItem(input: {
  report_type: ReportType;
  title: string;
  category: ItemCategory;
  description: string;
  location: string;
  occurred_at: string;
  image_url: string | null;
  reporter_name: string;
  reporter_contact: string;
  private_secret: string | null;
}): { item: PublicItem; matchesCreatedOrUpdated: number } {
  const db = getRawDb();
  const prefix = input.report_type === "lost" ? "LOST" : "FOUND";
  const id = `${prefix}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO items (
      id, report_type, title, category, description, location,
      occurred_at, image_url, reporter_name, reporter_contact,
      private_secret, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`
  ).run(
    id,
    input.report_type,
    input.title.trim(),
    input.category,
    input.description.trim(),
    input.location.trim(),
    input.occurred_at,
    input.image_url,
    input.reporter_name.trim() || "Campus Reporter",
    input.reporter_contact.trim() || "campus-desk@campus.edu",
    input.private_secret?.trim() || null,
    now
  );

  const matchesCreatedOrUpdated = recomputeMatchesInternal(db);
  const created = getItemByIdRaw(id)!;
  return { item: toPublicItem(created), matchesCreatedOrUpdated };
}

function recomputeMatchesInternal(db: DatabaseSync): number {
  const lostItems = db
    .prepare("SELECT * FROM items WHERE report_type = 'lost' AND status != 'recovered'")
    .all() as unknown as ItemRecord[];
  const foundItems = db
    .prepare("SELECT * FROM items WHERE report_type = 'found' AND status != 'recovered'")
    .all() as unknown as ItemRecord[];

  const now = new Date().toISOString();
  let count = 0;

  for (const lost of lostItems) {
    for (const found of foundItems) {
      const evaluation = evaluateMatchPair(lost, found);
      // Include plausible candidates >= 45% or exact category matches >= 38%
      const threshold = lost.category === found.category ? 38 : 55;
      if (evaluation.confidenceScore < threshold) {
        continue;
      }

      const existing = db
        .prepare(
          "SELECT id, status FROM matches WHERE lost_item_id = ? AND found_item_id = ?"
        )
        .get(lost.id, found.id) as { id: string; status: MatchStatus } | undefined;

      if (existing) {
        if (existing.status === "recovered" || existing.status === "dismissed") {
          continue;
        }
        db.prepare(
          `UPDATE matches
           SET confidence_score = ?, score_breakdown_json = ?, reasons_json = ?, updated_at = ?
           WHERE id = ?`
        ).run(
          evaluation.confidenceScore,
          JSON.stringify(evaluation.breakdown),
          JSON.stringify(evaluation.reasons),
          now,
          existing.id
        );
        count++;
      } else {
        const matchId = `M-${lost.id}-${found.id}`;
        db.prepare(
          `INSERT INTO matches (
            id, lost_item_id, found_item_id, confidence_score,
            score_breakdown_json, reasons_json, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'potential', ?, ?)`
        ).run(
          matchId,
          lost.id,
          found.id,
          evaluation.confidenceScore,
          JSON.stringify(evaluation.breakdown),
          JSON.stringify(evaluation.reasons),
          now,
          now
        );

        // Mark high-confidence items as matched if still open
        if (evaluation.confidenceScore >= 65) {
          db.prepare(
            "UPDATE items SET status = 'matched' WHERE id IN (?, ?) AND status = 'open'"
          ).run(lost.id, found.id);
        }

        // Create default redacted verification record
        const { publicQuestions, internalQuestions } = buildVerificationChallenges(
          lost,
          found
        );
        const zone =
          resolveCampusZone(found.location) || resolveCampusZone(lost.location);
        const custodyDesk =
          zone?.custodyDesk || "Central Campus Safety Lost & Found Desk";

        db.prepare(
          `INSERT OR IGNORE INTO verifications (
            match_id, questions_json, expected_json, passed,
            attempts, handover_status, custody_location, updated_at
          ) VALUES (?, ?, ?, 0, 0, 'awaiting_verification', ?, ?)`
        ).run(
          matchId,
          JSON.stringify(publicQuestions),
          JSON.stringify(internalQuestions),
          custodyDesk,
          now
        );
        count++;
      }
    }
  }

  return count;
}

export function runMatchingEngine(): number {
  const db = getRawDb();
  return recomputeMatchesInternal(db);
}

export function listMatchesWithItems(): MatchWithItems[] {
  const db = getRawDb();
  const rows = db
    .prepare(
      `SELECT m.*,
              v.handover_status,
              v.passed AS verification_passed,
              EXISTS(SELECT 1 FROM investigations i WHERE i.match_id = m.id) AS has_investigation
       FROM matches m
       LEFT JOIN verifications v ON v.match_id = m.id
       WHERE m.status != 'dismissed'
       ORDER BY m.confidence_score DESC, m.updated_at DESC`
    )
    .all() as unknown as Array<
    MatchRecord & {
      handover_status: HandoverStatus | null;
      verification_passed: number | null;
      has_investigation: number;
    }
  >;

  const results: MatchWithItems[] = [];
  for (const row of rows) {
    const lost = getItemByIdRaw(row.lost_item_id);
    const found = getItemByIdRaw(row.found_item_id);
    if (!lost || !found) continue;

    results.push({
      id: row.id,
      lost_item_id: row.lost_item_id,
      found_item_id: row.found_item_id,
      confidence_score: row.confidence_score,
      score_breakdown: JSON.parse(row.score_breakdown_json) as ScoreBreakdown,
      reasons: JSON.parse(row.reasons_json) as string[],
      status: row.status,
      created_at: row.created_at,
      updated_at: row.updated_at,
      lost_item: toPublicItem(lost),
      found_item: toPublicItem(found),
      has_investigation: Boolean(row.has_investigation),
      handover_status: row.handover_status || "awaiting_verification",
      verification_passed: Boolean(row.verification_passed),
    });
  }

  return results;
}

export function getMatchWithItemsById(matchId: string): MatchWithItems | null {
  const all = listMatchesWithItems();
  return all.find((m) => m.id === matchId) ?? null;
}

export function getMatchRaw(matchId: string): MatchRecord | null {
  const db = getRawDb();
  const row = db
    .prepare("SELECT * FROM matches WHERE id = ?")
    .get(matchId) as unknown as MatchRecord | undefined;
  return row ?? null;
}

export function getLatestInvestigation(matchId: string): InvestigationRecord | null {
  const db = getRawDb();
  const row = db
    .prepare(
      "SELECT * FROM investigations WHERE match_id = ? ORDER BY created_at DESC LIMIT 1"
    )
    .get(matchId) as
    | {
        id: string;
        match_id: string;
        overall_confidence: number;
        recommendation: string;
        orchestration_mode: "live-ai" | "deterministic-fallback";
        agents_json: string;
        created_at: string;
      }
    | undefined;

  if (!row) return null;
  return {
    id: row.id,
    match_id: row.match_id,
    overall_confidence: row.overall_confidence,
    recommendation: row.recommendation,
    orchestration_mode: row.orchestration_mode,
    agents: JSON.parse(row.agents_json) as AgentResult[],
    created_at: row.created_at,
  };
}

export function saveInvestigationResult(params: {
  matchId: string;
  overallConfidence: number;
  recommendation: string;
  orchestrationMode: "live-ai" | "deterministic-fallback";
  agents: AgentResult[];
  publicQuestions: VerificationQuestionPublic[];
  internalQuestions: VerificationQuestionInternal[];
  custodyDesk: string;
}): InvestigationRecord {
  const db = getRawDb();
  const now = new Date().toISOString();
  const id = `INV-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  db.prepare(
    `INSERT INTO investigations (
      id, match_id, overall_confidence, recommendation, orchestration_mode, agents_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.matchId,
    params.overallConfidence,
    params.recommendation,
    params.orchestrationMode,
    JSON.stringify(params.agents),
    now
  );

  // Sync verification questions and custody desk without resetting an already-verified case
  const existingVerif = db
    .prepare("SELECT passed, handover_status FROM verifications WHERE match_id = ?")
    .get(params.matchId) as
    | { passed: number; handover_status: HandoverStatus }
    | undefined;

  if (!existingVerif) {
    db.prepare(
      `INSERT INTO verifications (
        match_id, questions_json, expected_json, passed, attempts,
        handover_status, custody_location, updated_at
      ) VALUES (?, ?, ?, 0, 0, 'awaiting_verification', ?, ?)`
    ).run(
      params.matchId,
      JSON.stringify(params.publicQuestions),
      JSON.stringify(params.internalQuestions),
      params.custodyDesk,
      now
    );
  } else if (!existingVerif.passed) {
    db.prepare(
      `UPDATE verifications
       SET questions_json = ?, expected_json = ?, custody_location = ?, updated_at = ?
       WHERE match_id = ?`
    ).run(
      JSON.stringify(params.publicQuestions),
      JSON.stringify(params.internalQuestions),
      params.custodyDesk,
      now,
      params.matchId
    );
  }

  // Advance match status from potential -> awaiting_verification unless already verified/recovered
  db.prepare(
    `UPDATE matches
     SET status = CASE WHEN status IN ('potential', 'investigating') THEN 'awaiting_verification' ELSE status END,
         updated_at = ?
     WHERE id = ?`
  ).run(now, params.matchId);

  return {
    id,
    match_id: params.matchId,
    overall_confidence: params.overallConfidence,
    recommendation: params.recommendation,
    orchestration_mode: params.orchestrationMode,
    agents: params.agents,
    created_at: now,
  };
}

export function getVerificationStateInternal(matchId: string): {
  passed: boolean;
  handover_status: HandoverStatus;
  custody_location: string;
} {
  const db = getRawDb();
  const row = db
    .prepare(
      "SELECT passed, handover_status, custody_location FROM verifications WHERE match_id = ?"
    )
    .get(matchId) as
    | { passed: number; handover_status: HandoverStatus; custody_location: string }
    | undefined;
  return {
    passed: Boolean(row?.passed),
    handover_status: row?.handover_status || "awaiting_verification",
    custody_location: row?.custody_location || "Main Campus Lost & Found Desk",
  };
}

export function listRecoveryCasesPublic(): RecoveryCasePublic[] {
  const db = getRawDb();
  const matches = listMatchesWithItems();
  const cases: RecoveryCasePublic[] = [];

  for (const m of matches) {
    const v = db
      .prepare(
        `SELECT questions_json, claimant_name, passed, feedback, attempts,
                handover_status, custody_location, notes, verified_at, handed_over_at
         FROM verifications WHERE match_id = ?`
      )
      .get(m.id) as
      | {
          questions_json: string;
          claimant_name: string | null;
          passed: number;
          feedback: string | null;
          attempts: number;
          handover_status: HandoverStatus;
          custody_location: string;
          notes: string | null;
          verified_at: string | null;
          handed_over_at: string | null;
        }
      | undefined;

    if (!v) continue;

    cases.push({
      match_id: m.id,
      lost_item: m.lost_item,
      found_item: m.found_item,
      confidence_score: m.confidence_score,
      match_status: m.status,
      handover_status: v.handover_status,
      custody_location: v.custody_location,
      claimant_name: v.claimant_name,
      verification_attempts: v.attempts,
      verification_passed: Boolean(v.passed),
      verification_feedback: v.feedback,
      verified_at: v.verified_at,
      handed_over_at: v.handed_over_at,
      notes: v.notes,
      questions: JSON.parse(v.questions_json) as VerificationQuestionPublic[],
    });
  }

  return cases;
}

export function getRecoveryCasePublic(matchId: string): RecoveryCasePublic | null {
  return listRecoveryCasesPublic().find((c) => c.match_id === matchId) ?? null;
}

export function submitVerificationAttempt(params: {
  matchId: string;
  claimantName: string;
  answers: Record<string, string>;
}): {
  passed: boolean;
  feedback: string;
  recoveryCase: RecoveryCasePublic;
} {
  const db = getRawDb();
  const row = db
    .prepare("SELECT expected_json, attempts, handover_status FROM verifications WHERE match_id = ?")
    .get(params.matchId) as
    | { expected_json: string; attempts: number; handover_status: HandoverStatus }
    | undefined;

  if (!row) {
    throw new Error("Verification record not found for match.");
  }

  const internalQuestions = JSON.parse(
    row.expected_json
  ) as VerificationQuestionInternal[];
  const result = gradeVerificationSubmission(internalQuestions, params.answers);
  const now = new Date().toISOString();

  const nextHandoverStatus: HandoverStatus =
    row.handover_status === "handed_over"
      ? "handed_over"
      : result.passed
        ? "verified_ready_for_pickup"
        : "awaiting_verification";

  db.prepare(
    `UPDATE verifications
     SET claimant_name = ?,
         submitted_answers_json = ?,
         passed = ?,
         feedback = ?,
         attempts = attempts + 1,
         handover_status = ?,
         verified_at = CASE WHEN ? = 1 THEN COALESCE(verified_at, ?) ELSE verified_at END,
         updated_at = ?
     WHERE match_id = ?`
  ).run(
    params.claimantName.trim() || "Claimant",
    JSON.stringify(params.answers),
    result.passed ? 1 : 0,
    result.feedback,
    nextHandoverStatus,
    result.passed ? 1 : 0,
    now,
    now,
    params.matchId
  );

  if (result.passed) {
    db.prepare(
      `UPDATE matches
       SET status = CASE WHEN status = 'recovered' THEN 'recovered' ELSE 'verified' END,
           updated_at = ?
       WHERE id = ?`
    ).run(now, params.matchId);
  }

  const updated = getRecoveryCasePublic(params.matchId)!;
  return { passed: result.passed, feedback: result.feedback, recoveryCase: updated };
}

export function updateHandoverStatus(params: {
  matchId: string;
  handoverStatus: HandoverStatus;
  custodyLocation?: string;
  notes?: string;
}): RecoveryCasePublic {
  const db = getRawDb();
  const row = db
    .prepare("SELECT passed, handover_status FROM verifications WHERE match_id = ?")
    .get(params.matchId) as
    | { passed: number; handover_status: HandoverStatus }
    | undefined;

  if (!row) {
    throw new Error("Recovery case not found.");
  }

  // SECURITY GATE: Never permit handover without passed verification
  if (
    (params.handoverStatus === "handed_over" ||
      params.handoverStatus === "verified_ready_for_pickup") &&
    !row.passed
  ) {
    throw new Error(
      "Verification required: ownership verification must pass before authorizing or completing handover."
    );
  }

  const now = new Date().toISOString();
  const match = getMatchRaw(params.matchId);
  if (!match) {
    throw new Error("Match record not found.");
  }

  db.prepare(
    `UPDATE verifications
     SET handover_status = ?,
         custody_location = COALESCE(?, custody_location),
         notes = COALESCE(?, notes),
         handed_over_at = CASE WHEN ? = 'handed_over' THEN COALESCE(handed_over_at, ?) ELSE handed_over_at END,
         updated_at = ?
     WHERE match_id = ?`
  ).run(
    params.handoverStatus,
    params.custodyLocation?.trim() || null,
    params.notes?.trim() || null,
    params.handoverStatus,
    now,
    now,
    params.matchId
  );

  if (params.handoverStatus === "handed_over") {
    db.prepare("UPDATE matches SET status = 'recovered', updated_at = ? WHERE id = ?").run(
      now,
      params.matchId
    );
    db.prepare("UPDATE items SET status = 'recovered' WHERE id IN (?, ?)").run(
      match.lost_item_id,
      match.found_item_id
    );
  }

  return getRecoveryCasePublic(params.matchId)!;
}

export function getDashboardSummary(): DashboardSummary {
  const db = getRawDb();
  const lostCount = (
    db.prepare("SELECT COUNT(*) as c FROM items WHERE report_type = 'lost'").get() as {
      c: number;
    }
  ).c;
  const foundCount = (
    db.prepare("SELECT COUNT(*) as c FROM items WHERE report_type = 'found'").get() as {
      c: number;
    }
  ).c;
  const potentialMatches = (
    db
      .prepare(
        "SELECT COUNT(*) as c FROM matches WHERE status NOT IN ('recovered', 'dismissed')"
      )
      .get() as { c: number }
  ).c;
  const recoveredItems = (
    db
      .prepare("SELECT COUNT(*) as c FROM matches WHERE status = 'recovered'")
      .get() as { c: number }
  ).c;
  const investigationsRun = (
    db.prepare("SELECT COUNT(*) as c FROM investigations").get() as { c: number }
  ).c;
  const verifiedReady = (
    db
      .prepare(
        "SELECT COUNT(*) as c FROM verifications WHERE handover_status = 'verified_ready_for_pickup'"
      )
      .get() as { c: number }
  ).c;

  const recentItems = listPublicItems().slice(0, 8);
  const allMatches = listMatchesWithItems();
  const topMatches = allMatches
    .filter((m) => m.status !== "recovered" && m.handover_status !== "handed_over")
    .slice(0, 6);
  const aiStatus = getAIConfigStatus();

  return {
    counts: {
      totalLost: lostCount,
      totalFound: foundCount,
      potentialMatches,
      recoveredItems,
      investigationsRun,
      verifiedReady,
    },
    aiStatus: {
      visionConfigured: aiStatus.visionConfigured,
      llmConfigured: aiStatus.llmConfigured,
      providerLabel: aiStatus.providerLabel,
    },
    recentItems,
    topMatches,
  };
}

export function resetDemoDatabase(): DashboardSummary {
  const db = getRawDb();
  db.exec(`
    DELETE FROM verifications;
    DELETE FROM investigations;
    DELETE FROM matches;
    DELETE FROM items;
  `);
  seedDemoRows(db);
  return getDashboardSummary();
}
