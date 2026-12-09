"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  Bot,
  Play,
  Eye,
  GitCompareArrows,
  Compass,
  Lock,
  ClipboardCheck,
  BrainCircuit,
  Code2,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Loader2,
  ImageIcon,
  Clock,
} from "lucide-react";
import {
  AgentModeBadge,
  ConfidencePill,
  HandoverStatusBadge,
  MatchStatusBadge,
} from "@/components/Badges";
import { CheckCircle2 } from "lucide-react";
import type {
  AgentResult,
  InvestigationRecord,
  MatchWithItems,
} from "@/lib/types";

const AGENT_ICONS: Record<AgentResult["agentKey"], typeof Bot> = {
  master_detective: BrainCircuit,
  vision_agent: Eye,
  matching_agent: GitCompareArrows,
  context_agent: Compass,
  verification_agent: Lock,
  recovery_coordinator: ClipboardCheck,
};

function InvestigationRoomInner() {
  const searchParams = useSearchParams();
  const initialMatchId = searchParams.get("matchId") || "";

  const [matches, setMatches] = useState<MatchWithItems[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string>(initialMatchId);
  const [selectedMatch, setSelectedMatch] = useState<MatchWithItems | null>(null);
  const [investigation, setInvestigation] = useState<InvestigationRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openJsonMap, setOpenJsonMap] = useState<Record<string, boolean>>({});
  const [showFullJson, setShowFullJson] = useState(false);

  async function loadCase(targetMatchId?: string) {
    setLoading(true);
    setError(null);
    try {
      const qs = targetMatchId
        ? `?matchId=${encodeURIComponent(targetMatchId)}`
        : "";
      const res = await fetch(`/api/investigations${qs}`, { cache: "no-store" });
      const data = (await res.json()) as {
        matches?: MatchWithItems[];
        selectedMatch?: MatchWithItems | null;
        investigation?: InvestigationRecord | null;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Failed to load investigation room.");
      }
      setMatches(data.matches ?? []);
      setSelectedMatch(data.selectedMatch ?? null);
      setInvestigation(data.investigation ?? null);
      if (data.selectedMatch) {
        setSelectedMatchId(data.selectedMatch.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    const qs = initialMatchId
      ? `?matchId=${encodeURIComponent(initialMatchId)}`
      : "";
    fetch(`/api/investigations${qs}`, { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as {
          matches?: MatchWithItems[];
          selectedMatch?: MatchWithItems | null;
          investigation?: InvestigationRecord | null;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || "Failed to load investigation room.");
        }
        return data;
      })
      .then((data) => {
        if (!active) return;
        setMatches(data.matches ?? []);
        setSelectedMatch(data.selectedMatch ?? null);
        setInvestigation(data.investigation ?? null);
        if (data.selectedMatch) {
          setSelectedMatchId(data.selectedMatch.id);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load data.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialMatchId]);

  async function handleRunInvestigation() {
    if (!selectedMatchId) return;
    setRunning(true);
    setError(null);
    try {
      const res = await fetch("/api/investigations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId: selectedMatchId }),
      });
      const data = (await res.json()) as {
        investigation?: InvestigationRecord;
        match?: MatchWithItems;
        error?: string;
      };
      if (!res.ok || !data.investigation) {
        throw new Error(data.error || "Investigation workflow failed.");
      }
      setInvestigation(data.investigation);
      if (data.match) {
        setSelectedMatch(data.match);
        setMatches((prev) =>
          prev.map((m) => (m.id === data.match!.id ? data.match! : m))
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to execute agents.");
    } finally {
      setRunning(false);
    }
  }

  function toggleAgentJson(key: string) {
    setOpenJsonMap((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  const activeMatches = matches.filter(
    (m) => m.status !== "recovered" && m.handover_status !== "handed_over"
  );
  const recoveredMatches = matches.filter(
    (m) => m.status === "recovered" || m.handover_status === "handed_over"
  );
  const isRecoveredCase = Boolean(
    selectedMatch &&
      (selectedMatch.status === "recovered" ||
        selectedMatch.handover_status === "handed_over")
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 mb-2">
            <Bot className="w-3.5 h-3.5" />
            6-Agent Orchestration Pipeline
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            Investigation Room
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Execute Master Detective, Vision, Matching, Context, Verification, and Recovery Coordinator agents with structured JSON findings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Select match case"
            value={selectedMatchId}
            onChange={(e) => {
              setSelectedMatchId(e.target.value);
              loadCase(e.target.value);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-[#0F172A] max-w-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            {activeMatches.length > 0 && (
              <optgroup label="Active Investigations (Unrecovered)">
                {activeMatches.map((m) => (
                  <option key={m.id} value={m.id}>
                    [Active] {m.lost_item.title} ({m.confidence_score}%)
                  </option>
                ))}
              </optgroup>
            )}
            {recoveredMatches.length > 0 && (
              <optgroup label="Completed Recoveries (Historical)">
                {recoveredMatches.map((m) => (
                  <option key={m.id} value={m.id}>
                    [Recovered] {m.lost_item.title} ({m.confidence_score}%)
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          {isRecoveredCase ? (
            <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Completed Recovery · Closed
            </span>
          ) : (
            <button
              type="button"
              onClick={handleRunInvestigation}
              disabled={running || !selectedMatchId}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60 shadow-sm cursor-pointer"
            >
              {running ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Running 6 Agents...
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  {investigation ? "Re-run Investigation" : "Run 6-Agent Investigation"}
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Loading Investigation Room...
        </div>
      ) : !selectedMatch ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          No candidate matches available to investigate.
        </div>
      ) : (
        <>
          {/* Historical Recovery Notice */}
          {isRecoveredCase && (
            <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="text-sm text-emerald-950">
                <span className="font-semibold">
                  Historical Completed Recovery:
                </span>{" "}
                Ownership for this match was already verified and the item has been physically handed over. This dossier is preserved for audit history and is not an active investigation or awaiting pickup.
              </div>
            </div>
          )}

          {/* Case Dossier Header Card */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-mono font-semibold text-slate-500">
                  Case {selectedMatch.id}
                </span>
                <ConfidencePill score={selectedMatch.confidence_score} />
                <MatchStatusBadge status={selectedMatch.status} />
                {(selectedMatch.handover_status === "verified_ready_for_pickup" ||
                  selectedMatch.handover_status === "handed_over") && (
                  <HandoverStatusBadge status={selectedMatch.handover_status} />
                )}
              </div>
              <Link
                href={`/recovery?matchId=${encodeURIComponent(selectedMatch.id)}`}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold ${
                  isRecoveredCase
                    ? "bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200"
                    : "bg-emerald-600 text-white hover:bg-emerald-700"
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                {isRecoveredCase
                  ? "View Recovery Audit Record"
                  : "Proceed to Verification & Recovery"}
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { label: "Lost Item", item: selectedMatch.lost_item, badge: "text-rose-600" },
                { label: "Found Item", item: selectedMatch.found_item, badge: "text-indigo-600" },
              ].map(({ label, item, badge }) => (
                <div
                  key={item.id}
                  className="flex gap-3.5 p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/80"
                >
                  <div className="w-20 h-16 rounded-lg border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center">
                    {item.image_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={item.image_url}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-slate-300" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className={`text-[11px] font-bold uppercase ${badge}`}>
                      {label} · {item.id}
                    </div>
                    <div className="text-sm font-bold text-[#0F172A] truncate">
                      {item.title}
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                      {item.description}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {item.location} · {item.occurred_at.replace("T", " ")}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Investigation Findings */}
          {!investigation ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-3">
              <Bot className="w-10 h-10 text-indigo-500 mx-auto" />
              <h2 className="text-base font-bold text-[#0F172A]">
                Ready to Launch Multi-Agent Investigation
              </h2>
              <p className="text-sm text-slate-600 max-w-xl mx-auto">
                Click &ldquo;Run 6-Agent Investigation&rdquo; above to execute Vision, Matching, Context, Verification, Recovery Coordinator, and Master Detective synthesis for this case.
              </p>
              <button
                type="button"
                onClick={handleRunInvestigation}
                disabled={running}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Run 6-Agent Investigation Now
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Orchestration Verdict Banner */}
              <div
                className={`rounded-2xl p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  isRecoveredCase
                    ? "bg-slate-900 text-white border border-emerald-500/40"
                    : "bg-indigo-950 text-white"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono uppercase tracking-wider text-indigo-300">
                      {investigation.id}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                        isRecoveredCase
                          ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/30"
                          : "bg-indigo-800/80 text-indigo-100"
                      }`}
                    >
                      {isRecoveredCase
                        ? "Historical Audit · Case Closed"
                        : "Active Investigation"}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-800/80 text-indigo-100 text-[11px] font-semibold">
                      {investigation.orchestration_mode === "live-ai"
                        ? "Live Gemini AI Orchestration"
                        : "Deterministic Fallback Orchestration"}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-indigo-200">
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(investigation.created_at).toLocaleString()}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold">
                    Master Detective Adjudication: {investigation.overall_confidence}% Investigation Confidence
                  </h2>
                  <p className="text-sm text-indigo-100">
                    {investigation.recommendation}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowFullJson((prev) => !prev)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-800 hover:bg-indigo-700 text-xs font-semibold text-white shrink-0 cursor-pointer self-start"
                >
                  <Code2 className="w-4 h-4" />
                  {showFullJson ? "Hide Raw JSON" : "Inspect Full JSON"}
                </button>
              </div>

              {showFullJson && (
                <pre className="rounded-2xl bg-slate-900 text-slate-100 p-5 text-xs font-mono overflow-x-auto border border-slate-800 max-h-96">
                  {JSON.stringify(investigation, null, 2)}
                </pre>
              )}

              {/* 6 Agent Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {investigation.agents.map((agent) => {
                  const Icon = AGENT_ICONS[agent.agentKey] || Bot;
                  const jsonOpen = Boolean(openJsonMap[agent.agentKey]);
                  return (
                    <div
                      key={agent.agentKey}
                      className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between space-y-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                              <Icon className="w-5 h-5" />
                            </div>
                            <div>
                              <h3 className="text-base font-bold text-[#0F172A]">
                                {agent.agentName}
                              </h3>
                              <p className="text-xs text-slate-500">{agent.role}</p>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm font-bold text-indigo-700">
                              {agent.confidence}%
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {agent.durationMs}ms
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <ExecutionStatusBadge status={agent.status} />
                          <AgentModeBadge
                            mode={agent.mode}
                            providerLabel={agent.providerLabel}
                          />
                          <ContributionBadge
                            status={agent.status}
                            contribution={agent.contribution}
                          />
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {agent.providerLabel}
                          {agent.contribution?.roleInDecision
                            ? ` · ${agent.contribution.roleInDecision}`
                            : ""}
                        </div>

                        <p className="text-sm text-[#0F172A] font-medium leading-relaxed">
                          {agent.summary}
                        </p>

                        {(agent.input || agent.output) && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {agent.input && (
                              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                                  Agent Input
                                </div>
                                <dl className="space-y-1 text-[11px]">
                                  {Object.entries(agent.input).map(([k, v]) => (
                                    <div key={k} className="flex justify-between gap-2">
                                      <dt className="text-slate-500 truncate">{k}:</dt>
                                      <dd className="font-mono text-[#0F172A] text-right truncate max-w-[150px]">
                                        {formatKV(v)}
                                      </dd>
                                    </div>
                                  ))}
                                </dl>
                              </div>
                            )}
                            {agent.output && (
                              <div className="rounded-xl bg-indigo-50/40 border border-indigo-100 p-2.5">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-500 mb-1">
                                  Agent Output
                                </div>
                                <dl className="space-y-1 text-[11px]">
                                  {Object.entries(agent.output).map(([k, v]) => (
                                    <div key={k} className="flex justify-between gap-2">
                                      <dt className="text-slate-600 truncate">{k}:</dt>
                                      <dd className="font-mono font-semibold text-[#0F172A] text-right truncate max-w-[150px]">
                                        {formatKV(v)}
                                      </dd>
                                    </div>
                                  ))}
                                </dl>
                              </div>
                            )}
                          </div>
                        )}

                        <ul className="space-y-1.5 text-xs text-slate-600">
                          {agent.reasoning.map((step, i) => (
                            <li
                              key={i}
                              className="flex items-start gap-2 bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-100"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                              <span>{step}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => toggleAgentJson(agent.agentKey)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                        >
                          <Code2 className="w-3.5 h-3.5" />
                          {jsonOpen ? "Hide Agent JSON" : "View Structured JSON"}
                          {jsonOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {jsonOpen && (
                          <pre className="mt-2 rounded-xl bg-slate-900 text-slate-100 p-3 text-[11px] font-mono overflow-x-auto max-h-60">
                            {JSON.stringify(agent.data, null, 2)}
                          </pre>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function formatKV(val: unknown): string {
  if (val === null || val === undefined) return "none";
  if (Array.isArray(val)) return val.length > 0 ? val.join(", ") : "none";
  if (typeof val === "boolean") return val ? "yes" : "no";
  return String(val);
}

function ExecutionStatusBadge({ status }: { status: AgentResult["status"] }) {
  const styles: Record<AgentResult["status"], string> = {
    completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
    skipped: "bg-slate-100 text-slate-600 border-slate-200",
    error: "bg-rose-50 text-rose-700 border-rose-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border capitalize ${styles[status]}`}
    >
      {status}
    </span>
  );
}

function ContributionBadge({
  status,
  contribution,
}: {
  status: AgentResult["status"];
  contribution?: AgentResult["contribution"];
}) {
  if (!contribution) return null;
  const tones: Record<string, string> = {
    positive: "bg-indigo-50 text-indigo-700 border-indigo-200",
    neutral: "bg-slate-50 text-slate-700 border-slate-200",
    caution: "bg-amber-50 text-amber-800 border-amber-200",
    gate: "bg-violet-50 text-violet-700 border-violet-200",
  };

  let label = "Workflow Complete";
  if (status === "skipped" || contribution.kind === "skipped") {
    label = contribution.label || "Skipped · 0% weight";
  } else if (contribution.label) {
    label = contribution.label;
  } else if (contribution.weightPercent > 0) {
    label = `+${contribution.scoreImpact} pts · ${contribution.weightPercent}% weight`;
  } else if (contribution.signal === "gate") {
    label = "Security Gate · Non-scoring";
  }

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
        status === "skipped"
          ? tones.neutral
          : tones[contribution.signal] || tones.neutral
      }`}
    >
      {label}
    </span>
  );
}

export default function InvestigationRoomPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Loading Investigation Room...
        </div>
      }
    >
      <InvestigationRoomInner />
    </Suspense>
  );
}
