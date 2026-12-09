import type { AgentResult, HandoverStatus, ItemRecord } from "../types";

export interface RecoveryCoordinatorData {
  handoverStatus: HandoverStatus;
  custodyLocation: string;
  verificationGateCleared: boolean;
  alreadyRecovered: boolean;
  requiredBeforeHandover: string[];
  protocolSteps: string[];
}

export function runRecoveryCoordinator(params: {
  lost: ItemRecord;
  found: ItemRecord;
  recommendedCustodyDesk: string;
  verificationPassed: boolean;
  currentHandoverStatus: HandoverStatus;
}): AgentResult<RecoveryCoordinatorData> {
  const start = Date.now();
  const { found, recommendedCustodyDesk, verificationPassed, currentHandoverStatus } = params;

  const alreadyRecovered = currentHandoverStatus === "handed_over";
  const nextStatus: HandoverStatus = alreadyRecovered
    ? "handed_over"
    : verificationPassed
      ? "verified_ready_for_pickup"
      : "awaiting_verification";

  const requiredBeforeHandover = alreadyRecovered
    ? []
    : verificationPassed
      ? [
          "Confirm claimant campus photo ID at pickup desk",
          "Record handover receipt and close lost/found records",
        ]
      : [
          "Complete Verification Agent private ownership challenge",
          "Confirm claimant campus photo ID at pickup desk",
        ];

  const protocolSteps = [
    `Custody desk on record: ${recommendedCustodyDesk}`,
    `Found report contact on desk log: ${found.reporter_name}`,
    alreadyRecovered
      ? "Recovery COMPLETED — ownership verified and item already handed over (handover finalized and archived)."
      : verificationPassed
        ? "Verification gate CLEARED — item authorized for supervised campus handover."
        : "Verification gate LOCKED — handover blocked until private ownership verification passes.",
  ];

  const summary = alreadyRecovered
    ? `Case closed: item already verified and handed over via ${recommendedCustodyDesk}.`
    : verificationPassed
      ? `Ownership verified. Recovery Coordinator cleared pickup at ${recommendedCustodyDesk}.`
      : `Handover queued at ${recommendedCustodyDesk}; awaiting mandatory private ownership verification.`;

  const contribution = alreadyRecovered
    ? {
        kind: "workflow" as const,
        label: "Completed Handover · Closed",
        roleInDecision: "Confirmed historical handover; case is already recovered and closed.",
        weightPercent: 0,
        scoreImpact: 0,
        signal: "positive" as const,
      }
    : verificationPassed
      ? {
          kind: "workflow" as const,
          label: "Gate Cleared · Ready for Pickup",
          roleInDecision: "Verification gate cleared; custody release authorized for pickup.",
          weightPercent: 0,
          scoreImpact: 0,
          signal: "positive" as const,
        }
      : {
          kind: "gate" as const,
          label: "Gate Locked · Verification Required",
          roleInDecision: "Enforces mandatory ownership verification gate before custody release.",
          weightPercent: 0,
          scoreImpact: 0,
          signal: "gate" as const,
        };

  return {
    agentKey: "recovery_coordinator",
    agentName: "Recovery Coordinator",
    role: "Custody & Handover Workflow Manager",
    mode: "deterministic-fallback",
    providerLabel: "Deterministic Fallback (Custody Gate Controller)",
    status: "completed",
    durationMs: Math.max(2, Date.now() - start),
    confidence: alreadyRecovered ? 100 : verificationPassed ? 98 : 85,
    input: {
      recommendedCustodyDesk,
      verificationPassed,
      currentHandoverStatus,
      deskReporter: found.reporter_name,
    },
    output: {
      handoverStatus: nextStatus,
      custodyLocation: recommendedCustodyDesk,
      verificationGateCleared: verificationPassed,
      alreadyRecovered,
      nextStepsCount: requiredBeforeHandover.length,
    },
    contribution,
    summary,
    reasoning: protocolSteps,
    data: {
      handoverStatus: nextStatus,
      custodyLocation: recommendedCustodyDesk,
      verificationGateCleared: verificationPassed,
      alreadyRecovered,
      requiredBeforeHandover,
      protocolSteps,
    },
    timestamp: new Date().toISOString(),
  };
}
