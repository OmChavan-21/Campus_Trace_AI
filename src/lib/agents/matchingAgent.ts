import { compareDescriptionsWithAI, getAIConfigStatus } from "../aiClient";
import { computeTextSimilarity, extractAttributes } from "../matching";
import type { AgentResult, ItemRecord } from "../types";

export interface MatchingAgentData {
  categoryMatch: boolean;
  textSimilarityScore: number;
  lexicalScore: number;
  semanticConceptScore: number;
  sharedKeywords: string[];
  sharedAttributes: string[];
  matchedConcepts: string[];
  conflicts: string[];
  lostAttributes: ReturnType<typeof extractAttributes>;
  foundAttributes: ReturnType<typeof extractAttributes>;
}

export async function runMatchingAgent(
  lost: ItemRecord,
  found: ItemRecord
): Promise<AgentResult<MatchingAgentData>> {
  const start = Date.now();
  const categoryMatch = lost.category === found.category;
  const textSim = computeTextSimilarity(lost, found);
  const lostAttrs = extractAttributes(`${lost.title} ${lost.description}`);
  const foundAttrs = extractAttributes(`${found.title} ${found.description}`);

  const inputPayload = {
    lostCategory: lost.category,
    lostTitle: lost.title,
    foundCategory: found.category,
    foundTitle: found.title,
  };

  let semanticScore = textSim.score;
  let matchedConcepts = textSim.matchedConcepts;
  let conflicts = textSim.conflicts;
  let mode: "live-ai" | "deterministic-fallback" = "deterministic-fallback";
  let providerLabel = "Deterministic Fallback (Semantic Concept & Attribute Engine)";
  let aiSummary: string | null = null;

  const aiConfig = getAIConfigStatus();
  if (aiConfig.llmConfigured) {
    const aiSemantic = await compareDescriptionsWithAI({
      lostCategory: lost.category,
      lostTitle: lost.title,
      lostDescription: lost.description,
      foundCategory: found.category,
      foundTitle: found.title,
      foundDescription: found.description,
    });
    if (aiSemantic) {
      mode = "live-ai";
      providerLabel = aiSemantic.providerLabel;
      semanticScore = Math.round(textSim.score * 0.4 + aiSemantic.semanticScore * 0.6);
      matchedConcepts = [
        ...new Set([...matchedConcepts, ...aiSemantic.matchedMeanings]),
      ];
      conflicts = [
        ...new Set([...conflicts, ...aiSemantic.attributeConflicts]),
      ];
      aiSummary = aiSemantic.summary;
    }
  }

  const combinedScore = Math.max(
    5,
    Math.min(99, Math.round((categoryMatch ? 100 : 15) * 0.32 + semanticScore * 0.68))
  );

  const reasoning: string[] = [
    categoryMatch
      ? `Exact category match: "${lost.category}".`
      : `Category divergence: lost="${lost.category}" vs found="${found.category}".`,
    matchedConcepts.length > 0
      ? `Semantic concepts aligned (${textSim.semanticConceptScore}% concept cosine): ${matchedConcepts.join(", ")}.`
      : "No canonical semantic concept pairs overlapped.",
    textSim.sharedKeywords.length > 0
      ? `Stemmed lexical overlap (${textSim.lexicalScore}%): ${textSim.sharedKeywords.join(", ")}.`
      : "Minimal shared lexical tokens across item descriptions.",
    conflicts.length > 0
      ? `Detected attribute conflict(s): ${conflicts.join("; ")}.`
      : "No color or object-type contradictions detected.",
  ];

  const summary =
    aiSummary ||
    (combinedScore >= 75
      ? `Strong semantic & attribute alignment (${combinedScore}%) between "${lost.title}" and "${found.title}".`
      : combinedScore >= 50
        ? `Moderate semantic alignment (${combinedScore}%) — warrants contextual and private verification.`
        : `Weak semantic & category alignment (${combinedScore}%) — likely distinct items.`);

  return {
    agentKey: "matching_agent",
    agentName: "Matching Agent",
    role: "Semantic & Attribute Comparator",
    mode,
    providerLabel,
    status: "completed",
    durationMs: Math.max(3, Date.now() - start),
    confidence: combinedScore,
    input: inputPayload,
    output: {
      categoryMatch,
      semanticScore,
      lexicalScore: textSim.lexicalScore,
      matchedConcepts,
      conflicts,
    },
    contribution: {
      kind: "scoring",
      roleInDecision: "Primary semantic text, category, and attribute comparator.",
      weightPercent: 46,
      scoreImpact: Math.round(combinedScore * 0.46),
      signal:
        conflicts.length > 0
          ? "caution"
          : combinedScore >= 75
            ? "positive"
            : "neutral",
    },
    summary,
    reasoning,
    data: {
      categoryMatch,
      textSimilarityScore: semanticScore,
      lexicalScore: textSim.lexicalScore,
      semanticConceptScore: textSim.semanticConceptScore,
      sharedKeywords: textSim.sharedKeywords,
      sharedAttributes: textSim.sharedAttributes,
      matchedConcepts,
      conflicts,
      lostAttributes: lostAttrs,
      foundAttributes: foundAttrs,
    },
    timestamp: new Date().toISOString(),
  };
}
