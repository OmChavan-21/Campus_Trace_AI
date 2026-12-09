import {
  getItemByIdRaw,
  getMatchRaw,
  getVerificationStateInternal,
  saveInvestigationResult,
} from "../db";
import { evaluateMatchPair } from "../matching";
import type { AgentResult, InvestigationRecord } from "../types";
import { runContextAgent } from "./contextAgent";
import { runMasterDetective } from "./masterDetective";
import { runMatchingAgent } from "./matchingAgent";
import { runRecoveryCoordinator } from "./recoveryCoordinator";
import { runVerificationAgent } from "./verificationAgent";
import { runVisionAgent } from "./visionAgent";

export async function runInvestigationWorkflow(
  matchId: string
): Promise<InvestigationRecord> {
  const match = getMatchRaw(matchId);
  if (!match) {
    throw new Error(`Match ${matchId} not found.`);
  }

  const lost = getItemByIdRaw(match.lost_item_id);
  const found = getItemByIdRaw(match.found_item_id);
  if (!lost || !found) {
    throw new Error("Lost or found item referenced by match was not found.");
  }

  const baseline = evaluateMatchPair(lost, found);
  const verificationState = getVerificationStateInternal(matchId);

  // Stage 1: Vision Agent (async: supports live AI vision API if configured, else deterministic)
  const visionResult = await runVisionAgent(lost, found);

  // Stage 2: Matching Agent (semantic concept + optional live LLM comparison)
  const matchingResult = await runMatchingAgent(lost, found);

  // Stage 3: Context Agent (campus zone proximity & timeline chronology)
  const contextResult = runContextAgent(lost, found);

  // Stage 4: Verification Agent (synthesizes redacted private ownership challenges)
  const { agentResult: verificationResult, internalQuestions } =
    runVerificationAgent(lost, found);

  // Stage 5: Recovery Coordinator (custody desk & handover gate check)
  const recoveryResult = runRecoveryCoordinator({
    lost,
    found,
    recommendedCustodyDesk: contextResult.data.recommendedCustodyDesk,
    verificationPassed: verificationState.passed,
    currentHandoverStatus: verificationState.handover_status,
  });

  // Stage 6: Master Detective (coordinates & synthesizes all 5 specialist agents)
  const masterResult = await runMasterDetective({
    lost,
    found,
    baselineScore: baseline.confidenceScore,
    breakdown: baseline.breakdown,
    vision: visionResult,
    matching: matchingResult,
    context: contextResult,
    verification: verificationResult,
    recovery: recoveryResult,
  });

  const agents: AgentResult[] = [
    masterResult,
    visionResult,
    matchingResult,
    contextResult,
    verificationResult,
    recoveryResult,
  ];

  const saved = saveInvestigationResult({
    matchId,
    overallConfidence: masterResult.data.overallConfidence,
    recommendation: masterResult.data.recommendation,
    orchestrationMode: masterResult.mode,
    agents,
    publicQuestions: verificationResult.data.publicQuestions,
    internalQuestions,
    custodyDesk: contextResult.data.recommendedCustodyDesk,
  });

  return saved;
}
