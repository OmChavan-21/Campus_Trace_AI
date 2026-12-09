export type ReportType = "lost" | "found";

export type ItemCategory =
  | "Wallet & IDs"
  | "Electronics"
  | "Keys & Access"
  | "Bags & Backpacks"
  | "Bottles & Accessories"
  | "Books & Academics"
  | "Eyewear & Apparel"
  | "Other";

export type ItemStatus = "open" | "matched" | "recovered";

export type MatchStatus =
  | "potential"
  | "investigating"
  | "awaiting_verification"
  | "verified"
  | "recovered"
  | "dismissed";

export type HandoverStatus =
  | "pending_investigation"
  | "awaiting_verification"
  | "verified_ready_for_pickup"
  | "handed_over";

export type AgentMode = "live-ai" | "deterministic-fallback";

export interface ItemRecord {
  id: string;
  report_type: ReportType;
  title: string;
  category: ItemCategory;
  description: string;
  location: string;
  occurred_at: string;
  image_url: string | null;
  reporter_name: string;
  reporter_contact: string;
  /** Server-only secret/distinguishing detail. NEVER expose in public API responses. */
  private_secret: string | null;
  status: ItemStatus;
  created_at: string;
}

export type PublicItem = Omit<ItemRecord, "private_secret" | "reporter_contact"> & {
  has_private_secret: boolean;
};

export interface ScoreBreakdown {
  categoryScore: number;
  textScore: number;
  imageScore: number | null;
  locationScore: number;
  timeScore: number;
  weights: {
    category: number;
    text: number;
    image: number;
    location: number;
    time: number;
  };
}

export interface MatchRecord {
  id: string;
  lost_item_id: string;
  found_item_id: string;
  confidence_score: number;
  score_breakdown_json: string;
  reasons_json: string;
  status: MatchStatus;
  created_at: string;
  updated_at: string;
}

export interface MatchWithItems {
  id: string;
  lost_item_id: string;
  found_item_id: string;
  confidence_score: number;
  score_breakdown: ScoreBreakdown;
  reasons: string[];
  status: MatchStatus;
  created_at: string;
  updated_at: string;
  lost_item: PublicItem;
  found_item: PublicItem;
  has_investigation: boolean;
  handover_status: HandoverStatus;
  verification_passed: boolean;
}

export interface AgentContribution {
  kind?: "scoring" | "gate" | "workflow" | "skipped" | "orchestrator";
  label?: string;
  roleInDecision: string;
  weightPercent: number;
  scoreImpact: number;
  signal: "positive" | "neutral" | "caution" | "gate";
}

export interface AgentResult<T = unknown> {
  agentKey:
    | "master_detective"
    | "vision_agent"
    | "matching_agent"
    | "context_agent"
    | "verification_agent"
    | "recovery_coordinator";
  agentName: string;
  role: string;
  mode: AgentMode;
  providerLabel: string;
  status: "completed" | "skipped" | "error";
  durationMs: number;
  confidence: number;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  contribution: AgentContribution;
  summary: string;
  reasoning: string[];
  data: T;
  timestamp: string;
}

export interface VerificationQuestionPublic {
  id: string;
  prompt: string;
  hint: string;
  required: boolean;
}

export interface VerificationQuestionInternal extends VerificationQuestionPublic {
  expectedKeywords: string[];
  source: "lost_secret" | "found_secret" | "item_attribute";
}

export interface InvestigationRecord {
  id: string;
  match_id: string;
  overall_confidence: number;
  recommendation: string;
  orchestration_mode: AgentMode;
  agents: AgentResult[];
  created_at: string;
}

export interface RecoveryCasePublic {
  match_id: string;
  lost_item: PublicItem;
  found_item: PublicItem;
  confidence_score: number;
  match_status: MatchStatus;
  handover_status: HandoverStatus;
  custody_location: string;
  claimant_name: string | null;
  verification_attempts: number;
  verification_passed: boolean;
  verification_feedback: string | null;
  verified_at: string | null;
  handed_over_at: string | null;
  notes: string | null;
  questions: VerificationQuestionPublic[];
}

export interface DashboardSummary {
  counts: {
    totalLost: number;
    totalFound: number;
    potentialMatches: number;
    recoveredItems: number;
    investigationsRun: number;
    verifiedReady: number;
  };
  aiStatus: {
    visionConfigured: boolean;
    llmConfigured: boolean;
    providerLabel: string;
  };
  recentItems: PublicItem[];
  topMatches: MatchWithItems[];
}
