import fs from "node:fs";
import { resolveImageFilePath } from "./uploads";

export interface AIConfigStatus {
  visionConfigured: boolean;
  llmConfigured: boolean;
  provider: "gemini" | "openai" | "none";
  providerLabel: string;
}

const DEFAULT_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3-flash-preview",
  "gemini-flash-lite-latest",
  "gemini-3.8-flash",
];

function getGeminiModelChain(): string[] {
  const configured = process.env.GEMINI_MODEL?.trim();
  if (configured) {
    return [configured, ...DEFAULT_GEMINI_MODELS.filter((m) => m !== configured)];
  }
  return DEFAULT_GEMINI_MODELS;
}

export function getAIConfigStatus(): AIConfigStatus {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (geminiKey) {
    return {
      visionConfigured: true,
      llmConfigured: true,
      provider: "gemini",
      providerLabel: `Google Gemini API (${getGeminiModelChain()[0]})`,
    };
  }
  if (openaiKey) {
    return {
      visionConfigured: true,
      llmConfigured: true,
      provider: "openai",
      providerLabel: "OpenAI Vision & GPT API",
    };
  }
  return {
    visionConfigured: false,
    llmConfigured: false,
    provider: "none",
    providerLabel: "Deterministic Fallback Engine (No AI API Key Configured)",
  };
}

function getMimeType(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return "image/png";
}

function isRasterImage(filePath: string | null): filePath is string {
  if (!filePath) return false;
  const lower = filePath.toLowerCase();
  return (
    lower.endsWith(".png") ||
    lower.endsWith(".jpg") ||
    lower.endsWith(".jpeg") ||
    lower.endsWith(".webp") ||
    lower.endsWith(".gif")
  );
}

function parseJsonResponse<T>(rawText: string): T | null {
  const trimmed = rawText.trim();
  const unwrapped = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(unwrapped) as T;
  } catch {
    const start = unwrapped.indexOf("{");
    const end = unwrapped.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(unwrapped.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callConfiguredJSON<T>(params: {
  prompt: string;
  imagePaths?: string[];
}): Promise<{ parsed: T; providerLabel: string; modelUsed: string } | null> {
  const cfg = getAIConfigStatus();
  if (!cfg.llmConfigured) return null;

  if (cfg.provider === "gemini" && process.env.GEMINI_API_KEY) {
    const apiKey = process.env.GEMINI_API_KEY.trim();
    const parts: Array<Record<string, unknown>> = [{ text: params.prompt }];
    for (const p of params.imagePaths || []) {
      if (isRasterImage(p)) {
        const data = fs.readFileSync(/*turbopackIgnore: true*/ p).toString("base64");
        parts.push({
          inlineData: { mimeType: getMimeType(p), data },
        });
      }
    }

    for (const model of getGeminiModelChain()) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey,
            },
            body: JSON.stringify({
              contents: [{ parts }],
              generationConfig: {
                responseMimeType: "application/json",
                temperature: 0.2,
              },
            }),
            signal: AbortSignal.timeout(10000),
          }
        );
        if (!res.ok) {
          continue;
        }
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) continue;
        const parsed = parseJsonResponse<T>(text);
        if (!parsed) continue;

        return {
          parsed,
          providerLabel: `Google Gemini (${model})`,
          modelUsed: model,
        };
      } catch {
        // Try next Gemini model in chain, or fall back cleanly if all fail
        continue;
      }
    }
    return null;
  }

  if (cfg.provider === "openai" && process.env.OPENAI_API_KEY) {
    try {
      const content: Array<Record<string, unknown>> = [{ type: "text", text: params.prompt }];
      for (const p of params.imagePaths || []) {
        if (isRasterImage(p)) {
          const data = fs.readFileSync(/*turbopackIgnore: true*/ p).toString("base64");
          content.push({
            type: "image_url",
            image_url: { url: `data:${getMimeType(p)};base64,${data}` },
          });
        }
      }
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content }],
          response_format: { type: "json_object" },
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = json.choices?.[0]?.message?.content;
      if (!text) return null;
      const parsed = parseJsonResponse<T>(text);
      if (!parsed) return null;
      return {
        parsed,
        providerLabel: "OpenAI GPT-4o-mini",
        modelUsed: "gpt-4o-mini",
      };
    } catch {
      return null;
    }
  }

  return null;
}

export interface AIVisionAnalysisResult {
  visualSimilarityScore: number;
  detectedObjects: string[];
  detectedColors: string[];
  materialCues: string[];
  distinguishingFeatures: string[];
  discrepancies: string[];
  lostObservations: string[];
  foundObservations: string[];
  comparisonSummary: string;
  providerLabel: string;
}

export async function analyzeImagePairWithAI(params: {
  lostTitle: string;
  lostDescription: string;
  lostImageUrl: string | null;
  foundTitle: string;
  foundDescription: string;
  foundImageUrl: string | null;
}): Promise<AIVisionAnalysisResult | null> {
  const cfg = getAIConfigStatus();
  if (!cfg.visionConfigured) return null;

  const lostPath = resolveImageFilePath(params.lostImageUrl);
  const foundPath = resolveImageFilePath(params.foundImageUrl);
  const rasterPaths = [lostPath, foundPath].filter(isRasterImage);
  if (rasterPaths.length === 0) return null;

  const prompt = `You are the CampusTrace Vision Agent analyzing lost-and-found visual evidence.
Compare the attached image(s) alongside the public item reports:
Lost Item: "${params.lostTitle}" — ${params.lostDescription}
Found Item: "${params.foundTitle}" — ${params.foundDescription}

Identify concrete visual attributes (object type, color tones, materials, wear marks, accessories) and note any visual discrepancies.
Respond ONLY with valid JSON matching:
{
  "visualSimilarityScore": <integer 0-100>,
  "detectedObjects": ["item type 1"],
  "detectedColors": ["color 1"],
  "materialCues": ["material 1"],
  "distinguishingFeatures": ["feature 1"],
  "discrepancies": ["any conflict or empty array"],
  "lostObservations": ["visual observation for lost image"],
  "foundObservations": ["visual observation for found image"],
  "comparisonSummary": "concise 1-2 sentence visual comparison"
}`;

  const res = await callConfiguredJSON<Omit<AIVisionAnalysisResult, "providerLabel">>({
    prompt,
    imagePaths: rasterPaths,
  });
  if (!res) return null;

  return {
    ...res.parsed,
    visualSimilarityScore: Math.max(
      0,
      Math.min(100, Math.round(Number(res.parsed.visualSimilarityScore) || 50))
    ),
    detectedObjects: res.parsed.detectedObjects ?? [],
    detectedColors: res.parsed.detectedColors ?? [],
    materialCues: res.parsed.materialCues ?? [],
    distinguishingFeatures: res.parsed.distinguishingFeatures ?? [],
    discrepancies: res.parsed.discrepancies ?? [],
    lostObservations: res.parsed.lostObservations ?? [],
    foundObservations: res.parsed.foundObservations ?? [],
    providerLabel: `${res.providerLabel} Vision`,
  };
}

export interface AISemanticMatchResult {
  semanticScore: number;
  matchedMeanings: string[];
  attributeConflicts: string[];
  summary: string;
  providerLabel: string;
}

export async function compareDescriptionsWithAI(params: {
  lostCategory: string;
  lostTitle: string;
  lostDescription: string;
  foundCategory: string;
  foundTitle: string;
  foundDescription: string;
}): Promise<AISemanticMatchResult | null> {
  const prompt = `You are the CampusTrace Matching Agent. Evaluate semantic similarity beyond exact keywords.
Lost (${params.lostCategory}): "${params.lostTitle}" — ${params.lostDescription}
Found (${params.foundCategory}): "${params.foundTitle}" — ${params.foundDescription}

Respond ONLY with valid JSON:
{
  "semanticScore": <integer 0-100>,
  "matchedMeanings": ["shared semantic concept 1", "shared semantic concept 2"],
  "attributeConflicts": ["any concrete conflict or empty array"],
  "summary": "concise 1-sentence semantic assessment"
}`;

  const res = await callConfiguredJSON<Omit<AISemanticMatchResult, "providerLabel">>({
    prompt,
  });
  if (!res) return null;

  return {
    ...res.parsed,
    semanticScore: Math.max(
      0,
      Math.min(100, Math.round(Number(res.parsed.semanticScore) || 50))
    ),
    matchedMeanings: res.parsed.matchedMeanings ?? [],
    attributeConflicts: res.parsed.attributeConflicts ?? [],
    providerLabel: `${res.providerLabel} Semantic NLP`,
  };
}

export async function synthesizeCaseWithAI(params: {
  lostTitle: string;
  foundTitle: string;
  overallConfidence: number;
  specialistFindings: Array<{
    agent: string;
    confidence: number;
    summary: string;
    keyFindings: string[];
  }>;
  verificationGateCleared: boolean;
  custodyDesk: string;
  alreadyRecovered?: boolean;
}): Promise<{ recommendation: string; executiveReasoning: string[]; providerLabel: string } | null> {
  const prompt = `You are the CampusTrace Master Detective. Synthesize these specialist agent findings into a clear adjudication.
NEVER suggest skipping ownership verification. Match confidence is never proof of ownership.
${params.alreadyRecovered ? "IMPORTANT: This item is ALREADY HANDED OVER AND RECOVERED. Do NOT claim it is awaiting pickup or needs handover." : ""}
Case: Lost "${params.lostTitle}" vs Found "${params.foundTitle}"
Synthesized Confidence: ${params.overallConfidence}%
Verification Gate Cleared: ${params.verificationGateCleared}
Already Recovered: ${Boolean(params.alreadyRecovered)}
Custody Desk: ${params.custodyDesk}
Specialists: ${JSON.stringify(params.specialistFindings)}

Respond ONLY with valid JSON:
{
  "recommendation": "concise 1-2 sentence action recommendation",
  "executiveReasoning": ["synthesis bullet 1", "synthesis bullet 2"]
}`;

  const res = await callConfiguredJSON<{
    recommendation: string;
    executiveReasoning: string[];
  }>({ prompt });
  if (!res) return null;

  return {
    recommendation: res.parsed.recommendation,
    executiveReasoning: res.parsed.executiveReasoning ?? [],
    providerLabel: `${res.providerLabel} Adjudicator`,
  };
}
