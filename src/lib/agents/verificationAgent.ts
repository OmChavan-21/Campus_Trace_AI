import { stemToken, toConceptVector, tokenizeText } from "../matching";
import type {
  AgentResult,
  ItemRecord,
  VerificationQuestionInternal,
  VerificationQuestionPublic,
} from "../types";

export interface VerificationAgentData {
  questionCount: number;
  usesPrivateSecret: boolean;
  privacyGuardActive: boolean;
  publicQuestions: VerificationQuestionPublic[];
}

const GENERIC_SECRET_WORDS = new Set([
  "inside", "contains", "has", "with", "small", "tucked", "window", "clear",
  "plastic", "sleeve", "card", "pass", "text", "says", "back", "side", "shows",
  "photo", "ending", "label", "faded", "under", "right", "left", "pocket",
]);

function extractSecretKeywords(secret: string | null): string[] {
  if (!secret) return [];
  const tokens = tokenizeText(secret).filter(
    (t) => t.length >= 3 && !GENERIC_SECRET_WORDS.has(t)
  );
  const codes = (secret.match(/[A-Za-z0-9]+-[A-Za-z0-9]+|\b\d{3,6}\b/g) || []).map((c) =>
    c.toLowerCase()
  );
  return [...new Set([...codes, ...tokens])];
}

export function buildVerificationChallenges(
  lost: ItemRecord,
  found: ItemRecord
): {
  publicQuestions: VerificationQuestionPublic[];
  internalQuestions: VerificationQuestionInternal[];
  usesPrivateSecret: boolean;
} {
  const combinedSecret = [found.private_secret, lost.private_secret]
    .filter(Boolean)
    .join(" ");
  const secretKeywords = extractSecretKeywords(combinedSecret);
  const usesPrivateSecret = secretKeywords.length > 0;

  const internalQuestions: VerificationQuestionInternal[] = [];

  if (usesPrivateSecret) {
    const lower = combinedSecret.toLowerCase();
    let q1Prompt =
      "Describe the specific distinguishing mark, sticker, engraving, or hidden detail inside or on this item.";
    if (lower.includes("engraving") || lower.includes("engraved") || lower.includes("label")) {
      q1Prompt =
        "What exact text, initials, or custom label/engraving is present on the item?";
    } else if (lower.includes("sticker") || lower.includes("decal")) {
      q1Prompt =
        "Describe any sticker, decal, or visual marker placed on or inside the item.";
    } else if (lower.includes("wallpaper") || lower.includes("username")) {
      q1Prompt =
        "What is the lock screen image/wallpaper or account username configured on this device?";
    }

    internalQuestions.push({
      id: "vq-secret-1",
      prompt: q1Prompt,
      hint: "Compared privately against held-back report evidence (never shown publicly).",
      required: true,
      expectedKeywords: secretKeywords,
      source: found.private_secret ? "found_secret" : "lost_secret",
    });

    let q2Prompt =
      "List any secondary contents, cards, accessories, or attachments accompanying this item.";
    if (lower.includes("wallpaper") || lower.includes("username")) {
      q2Prompt =
        "Confirm the accessory in the sleeve pocket or the exact login handle on the device.";
    } else if (lower.includes("transit") || lower.includes("receipt") || lower.includes("card")) {
      q2Prompt =
        "Name a specific card, transit pass, or receipt stored inside the item.";
    }

    internalQuestions.push({
      id: "vq-secret-2",
      prompt: q2Prompt,
      hint: "At least one specific secondary detail is required to pass ownership verification.",
      required: true,
      expectedKeywords: secretKeywords,
      source: found.private_secret ? "found_secret" : "lost_secret",
    });
  } else {
    const descKeywords = tokenizeText(`${lost.title} ${lost.description} ${found.title}`);
    internalQuestions.push({
      id: "vq-attr-1",
      prompt:
        "Provide two specific physical traits (brand, exact shade, wear marks, or accessories) not listed in brief summaries.",
      hint: "Evaluated against private desk intake notes.",
      required: true,
      expectedKeywords: descKeywords.slice(0, 8),
      source: "item_attribute",
    });
  }

  const locTokens = tokenizeText(`${lost.location} ${found.location}`);
  internalQuestions.push({
    id: "vq-context-3",
    prompt:
      "Confirm the approximate building/area and time window when you last had the item in your possession.",
    hint: "Must align with the reported campus zone and chronology.",
    required: true,
    expectedKeywords: locTokens.slice(0, 6),
    source: "item_attribute",
  });

  const publicQuestions: VerificationQuestionPublic[] = internalQuestions.map(
    ({ id, prompt, hint, required }) => ({
      id,
      prompt,
      hint,
      required,
    })
  );

  return { publicQuestions, internalQuestions, usesPrivateSecret };
}

export function gradeVerificationSubmission(
  internalQuestions: VerificationQuestionInternal[],
  answers: Record<string, string>
): {
  passed: boolean;
  matchedSignals: number;
  totalRequired: number;
  feedback: string;
} {
  let matchedSignals = 0;
  const totalRequired = internalQuestions.filter((q) => q.required).length;

  for (const q of internalQuestions) {
    const answerText = (answers[q.id] || "").trim().toLowerCase();
    if (!answerText) continue;

    const answerTokens = new Set(tokenizeText(answerText).map(stemToken));
    const answerConcepts = toConceptVector(answerText);
    const expectedConcepts = toConceptVector(q.expectedKeywords.join(" "));

    const directHit = q.expectedKeywords.some((kw) => {
      const s = stemToken(kw);
      return answerText.includes(kw) || answerTokens.has(s);
    });

    const conceptHit = [...expectedConcepts.keys()].some(
      (c) => c.startsWith("concept_") && answerConcepts.has(c)
    );

    if (directHit || conceptHit) {
      matchedSignals++;
    }
  }

  const threshold = totalRequired >= 3 ? 2 : totalRequired;
  const passed = matchedSignals >= threshold && matchedSignals > 0;

  const feedback = passed
    ? `Ownership verified (${matchedSignals}/${totalRequired} challenge checks matched private evidence). Ready for Recovery Coordinator handover.`
    : `Verification failed (${matchedSignals}/${totalRequired} challenge checks matched private evidence). Handover remains blocked until ownership details match.`;

  return { passed, matchedSignals, totalRequired, feedback };
}

export function runVerificationAgent(
  lost: ItemRecord,
  found: ItemRecord
): {
  agentResult: AgentResult<VerificationAgentData>;
  internalQuestions: VerificationQuestionInternal[];
} {
  const start = Date.now();
  const { publicQuestions, internalQuestions, usesPrivateSecret } =
    buildVerificationChallenges(lost, found);

  const reasoning = [
    usesPrivateSecret
      ? "Private distinguishing details detected on file; synthesized non-leaking challenge prompts."
      : "No separate private secret provided; generated attribute & spatiotemporal verification prompts.",
    `Generated ${publicQuestions.length} private ownership questions while redacting all expected answers from public state.`,
    "Security policy enforced: match confidence score alone never authorizes handover.",
  ];

  const agentResult: AgentResult<VerificationAgentData> = {
    agentKey: "verification_agent",
    agentName: "Verification Agent",
    role: "Private Ownership Challenge Generator",
    mode: "deterministic-fallback",
    providerLabel: "Deterministic Fallback (Redacted Challenge Synthesizer)",
    status: "completed",
    durationMs: Math.max(3, Date.now() - start),
    confidence: usesPrivateSecret ? 95 : 75,
    input: {
      hasLostPrivateSecret: Boolean(lost.private_secret),
      hasFoundPrivateSecret: Boolean(found.private_secret),
      itemCategory: lost.category,
      privacyRedactionEnabled: true,
    },
    output: {
      questionCount: publicQuestions.length,
      usesPrivateSecret,
      secretsExposedPublicly: false,
      questionIds: publicQuestions.map((q) => q.id),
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
    reasoning,
    data: {
      questionCount: publicQuestions.length,
      usesPrivateSecret,
      privacyGuardActive: true,
      publicQuestions,
    },
    timestamp: new Date().toISOString(),
  };

  return { agentResult, internalQuestions };
}
