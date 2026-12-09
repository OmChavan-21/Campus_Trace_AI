import { computeLocationProximity } from "../campusLocations";
import { computeTimeConsistency } from "../matching";
import type { AgentResult, ItemRecord } from "../types";

export interface ContextAgentData {
  locationScore: number;
  timeScore: number;
  distanceMeters: number | null;
  estimatedWalkMinutes: number | null;
  relationshipLabel: string;
  sameZone: boolean;
  sameCluster: boolean;
  hoursDelta: number;
  minutesDelta: number;
  chronologyValid: boolean;
  windowBand: string;
  locationFactors: string[];
  timeFactors: string[];
  recommendedCustodyDesk: string;
}

export function runContextAgent(
  lost: ItemRecord,
  found: ItemRecord
): AgentResult<ContextAgentData> {
  const start = Date.now();
  const loc = computeLocationProximity(lost.location, found.location);
  const time = computeTimeConsistency(lost.occurred_at, found.occurred_at);

  const combinedScore = Math.round(loc.score * 0.58 + time.score * 0.42);
  const custodyDesk =
    loc.zoneB?.custodyDesk ||
    loc.zoneA?.custodyDesk ||
    "Central Campus Safety Lost & Found Desk";

  const reasoning = [
    ...loc.factors,
    ...time.factors,
    `Assigned campus custody desk: ${custodyDesk}.`,
  ];

  const summary =
    combinedScore >= 80
      ? `High spatiotemporal plausibility (${combinedScore}%): ${loc.relationshipLabel} and ${time.windowBand} chronology.`
      : combinedScore >= 55
        ? `Plausible campus context (${combinedScore}%): ${loc.relationshipLabel}, ${time.windowBand}.`
        : `Low spatiotemporal correlation (${combinedScore}%): ${loc.relationshipLabel}, ${time.windowBand}.`;

  return {
    agentKey: "context_agent",
    agentName: "Context Agent",
    role: "Spatiotemporal & Campus Geography Analyst",
    mode: "deterministic-fallback",
    providerLabel: "Deterministic Fallback (Campus Zone & Timeline Graph)",
    status: "completed",
    durationMs: Math.max(2, Date.now() - start),
    confidence: combinedScore,
    input: {
      lostLocation: lost.location,
      lostOccurredAt: lost.occurred_at,
      foundLocation: found.location,
      foundOccurredAt: found.occurred_at,
    },
    output: {
      locationScore: loc.score,
      timeScore: time.score,
      relationshipLabel: loc.relationshipLabel,
      distanceMeters: loc.distanceMeters,
      estimatedWalkMinutes: loc.estimatedWalkMinutes,
      windowBand: time.windowBand,
      chronologyValid: time.chronologyValid,
      recommendedCustodyDesk: custodyDesk,
    },
    contribution: {
      kind: "scoring",
      roleInDecision: "Validates campus spatial proximity and loss-to-found chronology.",
      weightPercent: 36,
      scoreImpact: Math.round(combinedScore * 0.36),
      signal: !time.chronologyValid
        ? "caution"
        : combinedScore >= 75
          ? "positive"
          : "neutral",
    },
    summary,
    reasoning,
    data: {
      locationScore: loc.score,
      timeScore: time.score,
      distanceMeters: loc.distanceMeters,
      estimatedWalkMinutes: loc.estimatedWalkMinutes,
      relationshipLabel: loc.relationshipLabel,
      sameZone: loc.sameZone,
      sameCluster: loc.sameCluster,
      hoursDelta: time.hoursDelta,
      minutesDelta: time.minutesDelta,
      chronologyValid: time.chronologyValid,
      windowBand: time.windowBand,
      locationFactors: loc.factors,
      timeFactors: time.factors,
      recommendedCustodyDesk: custodyDesk,
    },
    timestamp: new Date().toISOString(),
  };
}
