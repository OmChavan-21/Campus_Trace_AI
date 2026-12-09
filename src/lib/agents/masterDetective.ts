import { getAIConfigStatus, synthesizeCaseWithAI } from "../aiClient";
import type { AgentResult, ItemRecord, ScoreBreakdown } from "../types";
import type { ContextAgentData } from "./contextAgent";
import type { MatchingAgentData } from "./matchingAgent";
import type { RecoveryCoordinatorData } from "./recoveryCoordinator";
import type { VerificationAgentData } from "./verificationAgent";
import type { VisionAgentData } from "./visionAgent";

export interface MasterDetectiveData {
  overallConfidence: number;
  verdict: "high_priority_match" | "moderate_candidate" | "low_likelihood";
  recommendation: string;
  workflowStagesExecuted: string[];
  crossAgentSignals: string[];
  crossAgentConflicts: string[];
  disclaimer: string;
  agentConfidenceMap: Record<string, number>;
  contributionBreakdown: Record<
    string,
    { weightPercent: number; scoreImpact: number; signal: string }
  >;
}

export async function runMasterDetective(params: {
  lost: ItemRecord;
  found: ItemRecord;
  baselineScore: number;
  breakdown: ScoreBreakdown;
  vision: AgentResult<VisionAgentData>;
  matching: AgentResult<MatchingAgentData>;
  context: AgentResult<ContextAgentData>;
  verification: AgentResult<VerificationAgentData>;
  recovery: AgentResult<RecoveryCoordinatorData>;
}): Promise<AgentResult<MasterDetectiveData>> {
  const start = Date.now();
  const {
    lost,
    found,
    vision,
    matching,
    context,
    verification,
    recovery,
  } = params;

  const aiConfig = getAIConfigStatus();
  const visionScore = vision.data.visualSimilarityScore;
  const hasVisionSignal = visionScore !== null && vision.status !== "skipped";

  // Synchronize exact weights across scoring agents so contributions sum transparently
  const weights = hasVisionSignal
    ? { matching: 46, context: 36, vision: 18 }
    : { matching: 56, context: 44, vision: 0 };

  const matchingImpact = Math.round((matching.confidence * weights.matching) / 100);
  const contextImpact = Math.round((context.confidence * weights.context) / 100);
  const visionImpact = hasVisionSignal
    ? Math.round(((visionScore ?? 0) * weights.vision) / 100)
    : 0;

  matching.contribution.weightPercent = weights.matching;
  matching.contribution.scoreImpact = matchingImpact;
  context.contribution.weightPercent = weights.context;
  context.contribution.scoreImpact = contextImpact;
  vision.contribution.weightPercent = weights.vision;
  vision.contribution.scoreImpact = visionImpact;

  // Cross-agent conflict & corroboration synthesis
  const crossAgentConflicts: string[] = [
    ...matching.data.conflicts,
    ...vision.data.discrepancies,
  ];
  if (!context.data.chronologyValid) {
    crossAgentConflicts.push(
      `Timeline conflict (${context.data.windowBand}: ${context.data.hoursDelta}h)`
    );
  }
  if (!matching.data.categoryMatch) {
    crossAgentConflicts.push(
      `Category mismatch (${lost.category} vs ${found.category})`
    );
  }

  const crossAgentSignals: string[] = [];
  if (matching.data.matchedConcepts.length > 0) {
    crossAgentSignals.push(
      `Semantic match concepts: ${matching.data.matchedConcepts.join(", ")}`
    );
  }
  crossAgentSignals.push(
    `Spatial/temporal fit: ${context.data.relationshipLabel}, ${context.data.windowBand}`
  );
  if (hasVisionSignal) {
    crossAgentSignals.push(
      `Visual alignment (${vision.mode === "live-ai" ? "Live Vision AI" : "Deterministic"}): ${visionScore}%`
    );
  } else {
    crossAgentSignals.push("Visual comparison skipped (incomplete image pair)");
  }
  crossAgentSignals.push(
    `Verification gate: ${verification.data.questionCount} redacted questions (${verification.data.usesPrivateSecret ? "backed by private secret" : "attribute-based"})`
  );
  crossAgentSignals.push(
    `Custody status: ${recovery.data.handoverStatus.replace(/_/g, " ")} at ${recovery.data.custodyLocation}`
  );

  let rawScore = matchingImpact + contextImpact + visionImpact;
  if (crossAgentConflicts.length > 0 && !matching.data.categoryMatch) {
    rawScore = Math.max(10, rawScore - 8);
  }
  const clampedConfidence = Math.max(5, Math.min(99, rawScore));

  const isAlreadyRecovered = recovery.data.handoverStatus === "handed_over";

  let verdict: MasterDetectiveData["verdict"] = "low_likelihood";
  let recommendation =
    "Low match confidence. Keep both reports open for alternative candidates.";

  if (isAlreadyRecovered) {
    verdict = clampedConfidence >= 75 ? "high_priority_match" : "moderate_candidate";
    recommendation = `Completed Recovery (${clampedConfidence}%): Ownership was verified and the item has already been handed over at ${recovery.data.custodyLocation}. Historical audit only — no pickup pending.`;
  } else if (clampedConfidence >= 75) {
    verdict = "high_priority_match";
    recommendation = recovery.data.verificationGateCleared
      ? `High-confidence match (${clampedConfidence}%) and ownership verified — proceed to supervised handover at ${recovery.data.custodyLocation}.`
      : `High-priority match (${clampedConfidence}%). Route to Recovery page for mandatory private ownership verification before handover.`;
  } else if (clampedConfidence >= 52) {
    verdict = "moderate_candidate";
    recommendation = `Moderate match (${clampedConfidence}%). Require strict verification challenge answers before considering handover.`;
  }

  const reasoning = [
    `Synthesized outputs from 5 specialist agents for "${lost.title}" (${lost.id}) vs "${found.title}" (${found.id}).`,
    `Weighted score contributions: Matching (+${matchingImpact} pts, ${weights.matching}%) + Context (+${contextImpact} pts, ${weights.context}%) + Vision (+${visionImpact} pts, ${weights.vision}%) = ${clampedConfidence}%.`,
    crossAgentConflicts.length > 0
      ? `Cross-agent conflict flags: ${crossAgentConflicts.join("; ")}.`
      : "No cross-agent contradictions detected across semantics, visual evidence, or timeline.",
    isAlreadyRecovered
      ? `Recovery Coordinator confirmed this case is CLOSED (already handed over at ${recovery.data.custodyLocation}).`
      : `Verification Agent locked ${verification.data.questionCount} private challenge questions; Recovery Coordinator gate is ${recovery.data.verificationGateCleared ? "CLEARED" : "LOCKED"}.`,
    "Policy check: Investigation confidence guides triage only and never replaces private ownership verification.",
  ];

  let mode: "live-ai" | "deterministic-fallback" = "deterministic-fallback";
  let providerLabel = "Deterministic Orchestrator (Multi-Agent Rule Synthesizer)";

  if (aiConfig.llmConfigured) {
    const aiSynth = await synthesizeCaseWithAI({
      lostTitle: lost.title,
      foundTitle: found.title,
      overallConfidence: clampedConfidence,
      specialistFindings: [
        {
          agent: vision.agentName,
          confidence: vision.confidence,
          summary: vision.summary,
          keyFindings: vision.reasoning.slice(0, 2),
        },
        {
          agent: matching.agentName,
          confidence: matching.confidence,
          summary: matching.summary,
          keyFindings: matching.reasoning.slice(0, 2),
        },
        {
          agent: context.agentName,
          confidence: context.confidence,
          summary: context.summary,
          keyFindings: context.reasoning.slice(0, 2),
        },
        {
          agent: verification.agentName,
          confidence: verification.confidence,
          summary: verification.summary,
          keyFindings: verification.reasoning.slice(0, 2),
        },
        {
          agent: recovery.agentName,
          confidence: recovery.confidence,
          summary: recovery.summary,
          keyFindings: recovery.reasoning.slice(0, 2),
        },
      ],
      verificationGateCleared: recovery.data.verificationGateCleared,
      custodyDesk: recovery.data.custodyLocation,
      alreadyRecovered: isAlreadyRecovered,
    });

    if (aiSynth) {
      mode = "live-ai";
      providerLabel = aiSynth.providerLabel;
      recommendation = aiSynth.recommendation;
      reasoning.splice(2, 0, ...aiSynth.executiveReasoning);
    }
  }

  return {
    agentKey: "master_detective",
    agentName: "Master Detective",
    role: "Lead Case Orchestrator & Adjudicator",
    mode,
    providerLabel,
    status: "completed",
    durationMs: Math.max(3, Date.now() - start),
    confidence: clampedConfidence,
    input: {
      specialistAgentsConsulted: 5,
      visionConfidence: hasVisionSignal ? visionScore : "skipped",
      matchingConfidence: matching.confidence,
      contextConfidence: context.confidence,
      verificationQuestions: verification.data.questionCount,
      verificationGateCleared: recovery.data.verificationGateCleared,
    },
    output: {
      overallConfidence: clampedConfidence,
      verdict,
      conflictsDetected: crossAgentConflicts.length,
      custodyDesk: recovery.data.custodyLocation,
      nextAction: isAlreadyRecovered
        ? "Closed · Already handed over"
        : recovery.data.verificationGateCleared
          ? "Authorized for pickup"
          : "Require private ownership verification",
    },
    contribution: {
      kind: "orchestrator",
      label: isAlreadyRecovered ? "Historical Audit · 100%" : "100% Synthesis",
      roleInDecision: isAlreadyRecovered
        ? "Audits historical specialist findings for an already-recovered case."
        : "Coordinates all 5 specialists, resolves cross-agent conflicts, and issues final triage verdict.",
      weightPercent: 100,
      scoreImpact: clampedConfidence,
      signal:
        verdict === "high_priority_match"
          ? "positive"
          : verdict === "moderate_candidate"
            ? "neutral"
            : "caution",
    },
    summary: recommendation,
    reasoning,
    data: {
      overallConfidence: clampedConfidence,
      verdict,
      recommendation,
      workflowStagesExecuted: [
        "1. Vision Agent",
        "2. Matching Agent",
        "3. Context Agent",
        "4. Verification Agent",
        "5. Recovery Coordinator",
        "6. Master Detective Synthesis",
      ],
      crossAgentSignals,
      crossAgentConflicts,
      disclaimer:
        "Match and investigation scores measure investigative likelihood, never legal proof of ownership.",
      agentConfidenceMap: {
        vision: vision.confidence,
        matching: matching.confidence,
        context: context.confidence,
        verification: verification.confidence,
        recovery: recovery.confidence,
      },
      contributionBreakdown: {
        matching: {
          weightPercent: weights.matching,
          scoreImpact: matchingImpact,
          signal: matching.contribution.signal,
        },
        context: {
          weightPercent: weights.context,
          scoreImpact: contextImpact,
          signal: context.contribution.signal,
        },
        vision: {
          weightPercent: weights.vision,
          scoreImpact: visionImpact,
          signal: vision.contribution.signal,
        },
      },
    },
    timestamp: new Date().toISOString(),
  };
}
