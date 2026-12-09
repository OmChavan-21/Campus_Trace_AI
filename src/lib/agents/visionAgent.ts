import { analyzeImagePairWithAI, getAIConfigStatus } from "../aiClient";
import { computeImageSimilarity } from "../matching";
import type { AgentResult, ItemRecord } from "../types";
import { inspectLocalImage } from "../uploads";

export interface VisionAgentData {
  lostImagePresent: boolean;
  foundImagePresent: boolean;
  lostMetadata: ReturnType<typeof inspectLocalImage>;
  foundMetadata: ReturnType<typeof inspectLocalImage>;
  visualSimilarityScore: number | null;
  detectedObjects: string[];
  detectedColors: string[];
  materialCues: string[];
  discrepancies: string[];
  observations: string[];
  visionApiUsed: boolean;
}

export async function runVisionAgent(
  lost: ItemRecord,
  found: ItemRecord
): Promise<AgentResult<VisionAgentData>> {
  const start = Date.now();
  const aiStatus = getAIConfigStatus();
  const lostFp = inspectLocalImage(lost.image_url);
  const foundFp = inspectLocalImage(found.image_url);

  const inputPayload = {
    lostImageUrl: lost.image_url || "none",
    foundImageUrl: found.image_url || "none",
    lostFormat: lostFp.exists ? `${lostFp.format} (${lostFp.width ?? "?"}x${lostFp.height ?? "?"})` : "no image",
    foundFormat: foundFp.exists ? `${foundFp.format} (${foundFp.width ?? "?"}x${foundFp.height ?? "?"})` : "no image",
    aiVisionConfigured: aiStatus.visionConfigured,
  };

  // Attempt live AI vision when configured and at least one raster image exists
  if (aiStatus.visionConfigured && (lostFp.exists || foundFp.exists)) {
    const aiResult = await analyzeImagePairWithAI({
      lostTitle: lost.title,
      lostDescription: lost.description,
      lostImageUrl: lost.image_url,
      foundTitle: found.title,
      foundDescription: found.description,
      foundImageUrl: found.image_url,
    });

    if (aiResult) {
      const hasDiscrepancies = aiResult.discrepancies.length > 0;
      return {
        agentKey: "vision_agent",
        agentName: "Vision Agent",
        role: "Visual Evidence & Image Inspector",
        mode: "live-ai",
        providerLabel: aiResult.providerLabel,
        status: "completed",
        durationMs: Date.now() - start,
        confidence: aiResult.visualSimilarityScore,
        input: inputPayload,
        output: {
          visualSimilarityScore: aiResult.visualSimilarityScore,
          detectedObjects: aiResult.detectedObjects,
          detectedColors: aiResult.detectedColors,
          materialCues: aiResult.materialCues,
          discrepancies: aiResult.discrepancies,
          visionApiUsed: true,
        },
        contribution: {
          kind: "scoring",
          roleInDecision: "Evaluates uploaded item photos for visual attribute alignment and defects.",
          weightPercent: 18,
          scoreImpact: Math.round(aiResult.visualSimilarityScore * 0.18),
          signal: hasDiscrepancies
            ? "caution"
            : aiResult.visualSimilarityScore >= 70
              ? "positive"
              : "neutral",
        },
        summary: aiResult.comparisonSummary,
        reasoning: [
          ...aiResult.lostObservations.map((o) => `Lost image cue: ${o}`),
          ...aiResult.foundObservations.map((o) => `Found image cue: ${o}`),
          ...(aiResult.discrepancies.length > 0
            ? aiResult.discrepancies.map((d) => `Discrepancy: ${d}`)
            : ["No visual contradictions observed across uploaded photos."]),
        ],
        data: {
          lostImagePresent: lostFp.exists,
          foundImagePresent: foundFp.exists,
          lostMetadata: lostFp,
          foundMetadata: foundFp,
          visualSimilarityScore: aiResult.visualSimilarityScore,
          detectedObjects: aiResult.detectedObjects,
          detectedColors: aiResult.detectedColors,
          materialCues: aiResult.materialCues,
          discrepancies: aiResult.discrepancies,
          observations: [...aiResult.lostObservations, ...aiResult.foundObservations],
          visionApiUsed: true,
        },
        timestamp: new Date().toISOString(),
      };
    }
  }

  // Transparent deterministic fallback
  const imgComparison = computeImageSimilarity(lost.image_url, found.image_url);
  const sharedColors = lostFp.dominantColors.filter((c) =>
    foundFp.dominantColors.includes(c)
  );
  const sharedTags = lostFp.visualTags.filter((t) => foundFp.visualTags.includes(t));

  const reasoning: string[] = [];
  if (lostFp.exists) {
    reasoning.push(
      `Lost image inspected (${lostFp.format}, ${lostFp.width ?? "?"}x${lostFp.height ?? "?"}px, ${(lostFp.byteSize / 1024).toFixed(1)} KB, palette: ${lostFp.dominantColors.join(", ") || "neutral"}).`
    );
  } else {
    reasoning.push("Lost report has no uploaded image on file.");
  }

  if (foundFp.exists) {
    reasoning.push(
      `Found image inspected (${foundFp.format}, ${foundFp.width ?? "?"}x${foundFp.height ?? "?"}px, ${(foundFp.byteSize / 1024).toFixed(1)} KB, palette: ${foundFp.dominantColors.join(", ") || "neutral"}).`
    );
  } else {
    reasoning.push("Found report has no uploaded image on file.");
  }

  reasoning.push(imgComparison.explanation);
  reasoning.push(
    aiStatus.visionConfigured
      ? "Fallback notice: Live Vision API applies to raster uploads (PNG/JPG/WEBP); SVG demo graphics were analyzed deterministically."
      : "Fallback notice: No external Vision API key configured; visual similarity is derived deterministically from local file metadata, color palette, and visual tags."
  );

  const hasBothImages = imgComparison.score !== null;
  const summary = hasBothImages
    ? `Deterministic visual inspection scored ${imgComparison.score}% visual alignment across uploaded evidence.`
    : "Deterministic inspection completed; one or both reports lack a comparable image, so semantic and context signals carry full weight.";

  return {
    agentKey: "vision_agent",
    agentName: "Vision Agent",
    role: "Visual Evidence & Image Inspector",
    mode: "deterministic-fallback",
    providerLabel: "Deterministic Fallback (Local Image Fingerprinter)",
    status: lostFp.exists || foundFp.exists ? "completed" : "skipped",
    durationMs: Math.max(4, Date.now() - start),
    confidence: imgComparison.score ?? 50,
    input: inputPayload,
    output: {
      visualSimilarityScore: imgComparison.score,
      sharedPalette: sharedColors,
      sharedVisualTags: sharedTags,
      visionApiUsed: false,
    },
    contribution: {
      kind: hasBothImages ? "scoring" : "skipped",
      label: hasBothImages ? undefined : "Skipped · No image pair",
      roleInDecision: hasBothImages
        ? "Contributes visual similarity signal alongside text and campus context."
        : "Skipped in weighted scoring because image pair is incomplete.",
      weightPercent: hasBothImages ? 18 : 0,
      scoreImpact: hasBothImages ? Math.round((imgComparison.score ?? 0) * 0.18) : 0,
      signal:
        imgComparison.score === null
          ? "neutral"
          : imgComparison.score >= 70
            ? "positive"
            : "neutral",
    },
    summary,
    reasoning,
    data: {
      lostImagePresent: lostFp.exists,
      foundImagePresent: foundFp.exists,
      lostMetadata: lostFp,
      foundMetadata: foundFp,
      visualSimilarityScore: imgComparison.score,
      detectedObjects: sharedTags,
      detectedColors: sharedColors,
      materialCues: [],
      discrepancies: [],
      observations: reasoning.slice(0, 3),
      visionApiUsed: false,
    },
    timestamp: new Date().toISOString(),
  };
}
