import { computeLocationProximity } from "./campusLocations";
import type { ItemRecord, ScoreBreakdown } from "./types";
import { inspectLocalImage } from "./uploads";

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "near", "from", "that", "this", "was", "were",
  "have", "has", "had", "into", "onto", "around", "outside", "inside", "left",
  "found", "lost", "item", "campus", "turned", "desk", "front", "floor", "room",
  "building", "after", "before", "picked", "table", "bench", "minor", "small",
  "some", "very", "just", "there", "here", "been", "being", "about",
]);

/**
 * Canonical semantic concept groups so synonyms, paraphrases, and campus phrasing
 * align even when exact words differ (e.g., "billfold" <-> "wallet", "earbuds" <-> "airpods").
 */
const CONCEPT_GROUPS: Record<string, string[]> = {
  concept_wallet: ["wallet", "billfold", "bifold", "trifold", "cardholder", "purse"],
  concept_earbuds: ["airpods", "earbuds", "earphones", "headphones", "pods", "buds"],
  concept_laptop: ["macbook", "laptop", "notebook", "ultrabook", "chromebook"],
  concept_bottle: ["bottle", "flask", "hydro", "hydroflask", "thermos", "tumbler", "canteen"],
  concept_calculator: ["calculator", "ti-84", "ti84", "graphing", "texas"],
  concept_glasses: ["glasses", "eyeglasses", "spectacles", "eyewear", "frames", "shades"],
  concept_keys: ["key", "keys", "keychain", "keyring", "fob", "lanyard"],
  concept_backpack: ["backpack", "rucksack", "knapsack", "daypack", "bag", "satchel"],
  concept_sleeve: ["sleeve", "case", "cover", "pouch", "shell", "clamshell", "jacket"],
  concept_black: ["black", "ebony", "obsidian", "jet", "dark"],
  concept_navy_blue: ["navy", "blue", "cobalt", "indigo", "azure", "royal"],
  concept_green: ["green", "sage", "olive", "forest", "mint", "emerald"],
  concept_silver_grey: ["silver", "grey", "gray", "charcoal", "slate", "metallic", "aluminum"],
  concept_brown_tan: ["brown", "tan", "camel", "tortoiseshell", "amber", "cognac", "brass"],
  concept_red: ["red", "crimson", "burgundy", "maroon", "scarlet"],
  concept_leather: ["leather", "pebbled", "faux", "suede", "hide"],
  concept_silicone: ["silicone", "rubber", "rubberized", "matte"],
  concept_metal: ["stainless", "metal", "aluminum", "steel", "brass"],
  concept_clip: ["carabiner", "clip", "hook", "clasp", "zipper", "zippered"],
  concept_transit: ["metro", "metrolink", "transit", "bus", "rail", "pass"],
  concept_decal: ["sticker", "decal", "emblem", "logo", "patch", "label"],
  concept_damage: ["dent", "dented", "scratch", "scratched", "wear", "scuff", "faded"],
};

const WORD_TO_CONCEPT = new Map<string, string>();
for (const [concept, words] of Object.entries(CONCEPT_GROUPS)) {
  for (const w of words) {
    WORD_TO_CONCEPT.set(w, concept);
  }
}

const ATTRIBUTE_LEXICON: Record<string, string[]> = {
  color: [
    "black", "navy", "blue", "sage", "green", "silver", "grey", "gray",
    "charcoal", "white", "red", "brown", "tan", "gold", "brass", "tortoiseshell",
  ],
  material: [
    "leather", "silicone", "stainless", "metal", "felt", "canvas", "plastic", "denim",
  ],
  objectType: [
    "wallet", "bifold", "billfold", "airpods", "earbuds", "case", "bottle", "flask",
    "hydro", "calculator", "ti-84", "ti84", "macbook", "laptop", "sleeve", "glasses",
    "spectacles", "keychain", "keys", "lanyard", "backpack", "rucksack", "id",
  ],
  brand: ["apple", "hydro", "texas", "instruments", "patagonia", "macbook", "airpods", "herschel"],
};

export function stemToken(word: string): string {
  let w = word.toLowerCase().trim();
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  return w;
}

export function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^-+|-+$/g, ""))
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

export function toConceptVector(text: string, weight = 1): Map<string, number> {
  const vec = new Map<string, number>();
  const tokens = tokenizeText(text);
  for (const raw of tokens) {
    const stem = stemToken(raw);
    const concept =
      WORD_TO_CONCEPT.get(raw) ||
      WORD_TO_CONCEPT.get(stem) ||
      `tok_${stem}`;
    vec.set(concept, (vec.get(concept) || 0) + weight);
  }
  return vec;
}

function cosineSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const v of a.values()) normA += v * v;
  for (const v of b.values()) normB += v * v;
  if (normA === 0 || normB === 0) return 0;
  for (const [k, v] of a.entries()) {
    const bv = b.get(k);
    if (bv) dot += v * bv;
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function extractAttributes(text: string): {
  colors: string[];
  materials: string[];
  objectTypes: string[];
  brands: string[];
  concepts: string[];
} {
  const lower = text.toLowerCase();
  const findMatches = (list: string[]) =>
    list.filter((token) =>
      new RegExp(`\\b${token.replace("-", "[- ]?")}\\b`, "i").test(lower)
    );

  const concepts = [...toConceptVector(text).keys()]
    .filter((k) => k.startsWith("concept_"))
    .map((k) => k.replace("concept_", ""));

  return {
    colors: findMatches(ATTRIBUTE_LEXICON.color),
    materials: findMatches(ATTRIBUTE_LEXICON.material),
    objectTypes: findMatches(ATTRIBUTE_LEXICON.objectType),
    brands: findMatches(ATTRIBUTE_LEXICON.brand),
    concepts,
  };
}

export function computeTextSimilarity(
  lost: Pick<ItemRecord, "title" | "description">,
  found: Pick<ItemRecord, "title" | "description">
): {
  score: number;
  lexicalScore: number;
  semanticConceptScore: number;
  sharedKeywords: string[];
  sharedAttributes: string[];
  matchedConcepts: string[];
  conflicts: string[];
} {
  const lostTokens = new Set(tokenizeText(`${lost.title} ${lost.description}`).map(stemToken));
  const foundTokens = new Set(tokenizeText(`${found.title} ${found.description}`).map(stemToken));

  const sharedKeywords = [...lostTokens].filter((t) => foundTokens.has(t));
  const unionSize = new Set([...lostTokens, ...foundTokens]).size || 1;
  const jaccard = sharedKeywords.length / unionSize;

  // Title-weighted concept vector + description concept vector
  const lostVec = toConceptVector(lost.title, 2.0);
  for (const [k, v] of toConceptVector(lost.description, 1.0)) {
    lostVec.set(k, (lostVec.get(k) || 0) + v);
  }
  const foundVec = toConceptVector(found.title, 2.0);
  for (const [k, v] of toConceptVector(found.description, 1.0)) {
    foundVec.set(k, (foundVec.get(k) || 0) + v);
  }

  const conceptCosine = cosineSimilarity(lostVec, foundVec);
  const matchedConcepts = [...lostVec.keys()]
    .filter((k) => k.startsWith("concept_") && foundVec.has(k))
    .map((k) => k.replace("concept_", ""));

  // Attribute comparison (color, material, brand, object type)
  const attrA = extractAttributes(`${lost.title} ${lost.description}`);
  const attrB = extractAttributes(`${found.title} ${found.description}`);

  const allA = new Set([
    ...attrA.colors,
    ...attrA.materials,
    ...attrA.objectTypes,
    ...attrA.brands,
    ...attrA.concepts,
  ]);
  const allB = new Set([
    ...attrB.colors,
    ...attrB.materials,
    ...attrB.objectTypes,
    ...attrB.brands,
    ...attrB.concepts,
  ]);
  const sharedAttributes = [...allA].filter((a) => allB.has(a));
  const attrUnion = new Set([...allA, ...allB]).size;
  const attrScore = attrUnion > 0 ? sharedAttributes.length / attrUnion : 0;

  // Contradiction detection: e.g., explicit distinct color families ("red" vs "blue")
  const conflicts: string[] = [];
  const colorConceptsA = attrA.concepts.filter((c) =>
    ["black", "navy_blue", "green", "silver_grey", "brown_tan", "red"].includes(c)
  );
  const colorConceptsB = attrB.concepts.filter((c) =>
    ["black", "navy_blue", "green", "silver_grey", "brown_tan", "red"].includes(c)
  );
  if (
    colorConceptsA.length > 0 &&
    colorConceptsB.length > 0 &&
    !colorConceptsA.some((c) => colorConceptsB.includes(c))
  ) {
    conflicts.push(
      `Color mismatch (${colorConceptsA.join("/")} vs ${colorConceptsB.join("/")})`
    );
  }

  const lexicalScore = Math.min(100, Math.round(jaccard * 145));
  const semanticConceptScore = Math.min(100, Math.round(conceptCosine * 105));

  const combined =
    conceptCosine * 0.52 + jaccard * 0.23 + attrScore * 0.25;
  let score = Math.min(100, Math.round(combined * 112));
  if (conflicts.length > 0) {
    score = Math.max(10, score - 22);
  }

  return {
    score,
    lexicalScore,
    semanticConceptScore,
    sharedKeywords: sharedKeywords.slice(0, 8),
    sharedAttributes: sharedAttributes.slice(0, 8),
    matchedConcepts,
    conflicts,
  };
}

export interface TimeConsistencyAnalysis {
  score: number;
  hoursDelta: number;
  minutesDelta: number;
  chronologyValid: boolean;
  windowBand:
    | "Immediate (<1h)"
    | "Short Window (1–4h)"
    | "Same Day (4–24h)"
    | "Multi-Day (1–3d)"
    | "Extended (>3d)"
    | "Minor Offset (Found slightly earlier)"
    | "Chronology Conflict"
    | "Unknown";
  factors: string[];
  explanation: string;
}

export function computeTimeConsistency(
  lostOccurredAt: string,
  foundOccurredAt: string
): TimeConsistencyAnalysis {
  const lostTime = new Date(lostOccurredAt).getTime();
  const foundTime = new Date(foundOccurredAt).getTime();

  if (Number.isNaN(lostTime) || Number.isNaN(foundTime)) {
    return {
      score: 50,
      hoursDelta: 0,
      minutesDelta: 0,
      chronologyValid: true,
      windowBand: "Unknown",
      factors: ["One or both timestamps were incomplete; assigned neutral 50% time score."],
      explanation: "Timestamps could not be precisely compared.",
    };
  }

  const diffMinutes = Math.round((foundTime - lostTime) / (1000 * 60));
  const diffHours = Math.round((diffMinutes / 60) * 10) / 10;

  if (diffMinutes >= 0 && diffHours <= 1) {
    return {
      score: 99,
      hoursDelta: diffHours,
      minutesDelta: diffMinutes,
      chronologyValid: true,
      windowBand: "Immediate (<1h)",
      factors: [
        `Found ${diffMinutes} min (${diffHours}h) after reported loss.`,
        "Chronology order is valid (found after lost) within an immediate recovery window.",
      ],
      explanation: `Found ${diffMinutes} minutes after reported loss — immediate chronological alignment.`,
    };
  }
  if (diffHours > 1 && diffHours <= 4) {
    return {
      score: 95,
      hoursDelta: diffHours,
      minutesDelta: diffMinutes,
      chronologyValid: true,
      windowBand: "Short Window (1–4h)",
      factors: [
        `Found ${diffHours}h (${diffMinutes} min) after reported loss.`,
        "Chronology is valid and tight — strong same-session campus recovery window.",
      ],
      explanation: `Found ${diffHours}h after reported loss — tight chronological match.`,
    };
  }
  if (diffHours > 4 && diffHours <= 24) {
    return {
      score: 86,
      hoursDelta: diffHours,
      minutesDelta: diffMinutes,
      chronologyValid: true,
      windowBand: "Same Day (4–24h)",
      factors: [
        `Found ${diffHours}h after loss (within a 24-hour window).`,
        "Chronology is valid; typical same-day or overnight desk turn-in delay.",
      ],
      explanation: `Found ${diffHours}h after loss (same 24-hour window).`,
    };
  }
  if (diffHours > 24 && diffHours <= 72) {
    return {
      score: 68,
      hoursDelta: diffHours,
      minutesDelta: diffMinutes,
      chronologyValid: true,
      windowBand: "Multi-Day (1–3d)",
      factors: [
        `Found ${Math.round(diffHours)}h (~${Math.round(diffHours / 24)} days) after reported loss.`,
        "Chronology is valid; extended lag reduces certainty slightly.",
      ],
      explanation: `Found ${Math.round(diffHours)}h (${Math.round(diffHours / 24)} days) after reported loss.`,
    };
  }
  if (diffHours > 72) {
    return {
      score: 45,
      hoursDelta: diffHours,
      minutesDelta: diffMinutes,
      chronologyValid: true,
      windowBand: "Extended (>3d)",
      factors: [
        `Found ${Math.round(diffHours / 24)} days after reported loss.`,
        "Chronology is valid but multi-day gap lowers temporal weight.",
      ],
      explanation: `Found ${Math.round(diffHours / 24)} days after loss; still plausible.`,
    };
  }
  if (diffHours >= -3) {
    return {
      score: 60,
      hoursDelta: diffHours,
      minutesDelta: diffMinutes,
      chronologyValid: false,
      windowBand: "Minor Offset (Found slightly earlier)",
      factors: [
        `Found timestamp is ${Math.abs(diffHours)}h earlier than estimated loss time.`,
        "Small negative offset often reflects an approximate 'last seen' estimate.",
      ],
      explanation: `Found timestamp is ${Math.abs(diffHours)}h earlier than estimated loss time (possible estimate offset).`,
    };
  }
  return {
    score: 18,
    hoursDelta: diffHours,
    minutesDelta: diffMinutes,
    chronologyValid: false,
    windowBand: "Chronology Conflict",
    factors: [
      `Found timestamp precedes reported loss by ${Math.abs(diffHours)}h.`,
      "Significant timeline conflict — found item was logged well before owner reported losing it.",
    ],
    explanation: `Found timestamp precedes reported loss by ${Math.abs(diffHours)}h — unlikely chronology.`,
  };
}

export function computeImageSimilarity(
  lostImageUrl: string | null,
  foundImageUrl: string | null
): {
  score: number | null;
  explanation: string;
} {
  if (!lostImageUrl || !foundImageUrl) {
    return {
      score: null,
      explanation: "Image similarity omitted (one or both reports lack an uploaded image).",
    };
  }

  const fpA = inspectLocalImage(lostImageUrl);
  const fpB = inspectLocalImage(foundImageUrl);

  if (!fpA.exists || !fpB.exists) {
    return {
      score: null,
      explanation: "Image similarity unavailable (image file missing on disk).",
    };
  }

  if (fpA.sha256Short && fpA.sha256Short === fpB.sha256Short) {
    return {
      score: 100,
      explanation: "Exact image hash match detected.",
    };
  }

  const colorsA = new Set(fpA.dominantColors);
  const colorsB = new Set(fpB.dominantColors);
  const sharedColors = [...colorsA].filter((c) => colorsB.has(c));

  const tagsA = new Set(fpA.visualTags);
  const tagsB = new Set(fpB.visualTags);
  const sharedTags = [...tagsA].filter((t) => tagsB.has(t));

  let score = 45;
  const notes: string[] = [];

  if (sharedColors.length > 0) {
    score += Math.min(30, sharedColors.length * 18);
    notes.push(`matching color tone (${sharedColors.join(", ")})`);
  }
  if (sharedTags.length > 0) {
    score += Math.min(25, sharedTags.length * 15);
    notes.push(`shared visual features (${sharedTags.join(", ")})`);
  }
  if (fpA.aspectRatio && fpB.aspectRatio && Math.abs(fpA.aspectRatio - fpB.aspectRatio) < 0.25) {
    score += 5;
  }

  score = Math.min(96, score);
  const explanation =
    notes.length > 0
      ? `Visual comparison shows ${notes.join(" and ")}.`
      : `Both reports include ${fpA.format}/${fpB.format} images; neutral visual overlap without vision API.`;

  return { score, explanation };
}

export function evaluateMatchPair(
  lost: ItemRecord,
  found: ItemRecord
): {
  confidenceScore: number;
  breakdown: ScoreBreakdown;
  reasons: string[];
} {
  const categoryScore = lost.category === found.category ? 100 : 10;
  const textResult = computeTextSimilarity(lost, found);
  const locResult = computeLocationProximity(lost.location, found.location);
  const timeResult = computeTimeConsistency(lost.occurred_at, found.occurred_at);
  const imageResult = computeImageSimilarity(lost.image_url, found.image_url);

  const weights =
    imageResult.score !== null
      ? { category: 0.2, text: 0.32, image: 0.18, location: 0.18, time: 0.12 }
      : { category: 0.25, text: 0.38, image: 0, location: 0.22, time: 0.15 };

  const weighted =
    categoryScore * weights.category +
    textResult.score * weights.text +
    (imageResult.score ?? 0) * weights.image +
    locResult.score * weights.location +
    timeResult.score * weights.time;

  const confidenceScore = Math.max(0, Math.min(99, Math.round(weighted)));

  const reasons: string[] = [];
  if (categoryScore === 100) {
    reasons.push(`Exact category match: ${lost.category}.`);
  } else {
    reasons.push(`Category mismatch (${lost.category} vs ${found.category}).`);
  }

  if (textResult.matchedConcepts.length > 0) {
    reasons.push(
      `Semantic concept alignment (${textResult.semanticConceptScore}%): ${textResult.matchedConcepts.join(", ")}.`
    );
  } else if (textResult.sharedKeywords.length > 0) {
    reasons.push(`Shared description keywords: ${textResult.sharedKeywords.join(", ")}.`);
  } else {
    reasons.push("Low semantic overlap between titles and descriptions.");
  }

  if (textResult.conflicts.length > 0) {
    reasons.push(`Attribute warning: ${textResult.conflicts.join("; ")}.`);
  }

  reasons.push(locResult.explanation);
  reasons.push(timeResult.explanation);
  if (imageResult.score !== null) {
    reasons.push(imageResult.explanation);
  }

  return {
    confidenceScore,
    breakdown: {
      categoryScore,
      textScore: textResult.score,
      imageScore: imageResult.score,
      locationScore: locResult.score,
      timeScore: timeResult.score,
      weights,
    },
    reasons,
  };
}
