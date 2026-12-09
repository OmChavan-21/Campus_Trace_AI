import type { AgentMode, HandoverStatus, ItemStatus, MatchStatus } from "@/lib/types";

export function ConfidencePill({ score }: { score: number }) {
  const tone =
    score >= 80
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : score >= 60
        ? "bg-indigo-50 text-indigo-700 border-indigo-200"
        : "bg-amber-50 text-amber-700 border-amber-200";

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border whitespace-nowrap ${tone}`}
    >
      <span>{score}%</span>
      <span className="font-normal opacity-80">Confidence</span>
    </span>
  );
}

export function ItemStatusBadge({ status }: { status: ItemStatus }) {
  const styles: Record<ItemStatus, string> = {
    open: "bg-slate-100 text-slate-700 border-slate-200",
    matched: "bg-indigo-50 text-indigo-700 border-indigo-200",
    recovered: "bg-emerald-50 text-emerald-700 border-emerald-200",
  };
  const labels: Record<ItemStatus, string> = {
    open: "Open",
    matched: "Match Found",
    recovered: "Recovered",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export function MatchStatusBadge({ status }: { status: MatchStatus }) {
  const styles: Record<MatchStatus, string> = {
    potential: "bg-amber-50 text-amber-700 border-amber-200",
    investigating: "bg-indigo-50 text-indigo-700 border-indigo-200",
    awaiting_verification: "bg-violet-50 text-violet-700 border-violet-200",
    verified: "bg-sky-50 text-sky-700 border-sky-200",
    recovered: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dismissed: "bg-slate-100 text-slate-500 border-slate-200",
  };
  const labels: Record<MatchStatus, string> = {
    potential: "Potential Match",
    investigating: "Investigating",
    awaiting_verification: "Awaiting Verification",
    verified: "Verified",
    recovered: "Recovered",
    dismissed: "Dismissed",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export function HandoverStatusBadge({ status }: { status: HandoverStatus }) {
  const styles: Record<HandoverStatus, string> = {
    pending_investigation: "bg-slate-100 text-slate-700 border-slate-200",
    awaiting_verification: "bg-amber-50 text-amber-700 border-amber-200",
    verified_ready_for_pickup: "bg-indigo-50 text-indigo-700 border-indigo-200",
    handed_over: "bg-emerald-50 text-emerald-700 border-emerald-200",
  };
  const labels: Record<HandoverStatus, string> = {
    pending_investigation: "Pending Investigation",
    awaiting_verification: "Awaiting Verification",
    verified_ready_for_pickup: "Verified · Ready for Pickup",
    handed_over: "Handed Over · Recovered",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export function AgentModeBadge({
  mode,
  providerLabel,
}: {
  mode: AgentMode;
  providerLabel?: string;
}) {
  if (mode === "live-ai") {
    const isGemini = providerLabel?.toLowerCase().includes("gemini");
    return (
      <span
        title={providerLabel}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        {isGemini ? "Live Gemini AI" : "Live AI API"}
      </span>
    );
  }
  return (
    <span
      title={providerLabel}
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200"
    >
      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
      Deterministic Fallback
    </span>
  );
}
