"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  GitCompareArrows,
  ShieldAlert,
  Bot,
  ShieldCheck,
  RefreshCw,
  MapPin,
  Clock,
  ImageIcon,
  CheckCircle2,
} from "lucide-react";
import {
  ConfidencePill,
  HandoverStatusBadge,
  MatchStatusBadge,
} from "@/components/Badges";
import type { MatchWithItems } from "@/lib/types";

function ScoreBar({
  label,
  value,
  muted,
}: {
  label: string;
  value: number | null;
  muted?: boolean;
}) {
  const pct = value ?? 0;
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="font-medium text-slate-600">{label}</span>
        <span className="font-semibold text-[#0F172A]">
          {value === null ? "N/A" : `${pct}%`}
        </span>
      </div>
      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${
            muted || value === null
              ? "bg-slate-300"
              : pct >= 80
                ? "bg-emerald-500"
                : pct >= 60
                  ? "bg-indigo-600"
                  : "bg-amber-500"
          }`}
          style={{ width: `${value === null ? 0 : pct}%` }}
        />
      </div>
    </div>
  );
}

export default function MatchesPage() {
  const [matches, setMatches] = useState<MatchWithItems[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [filter, setFilter] = useState<"all" | "active" | "recovered">("all");
  const [notice, setNotice] = useState<string | null>(null);

  async function loadMatches() {
    try {
      const res = await fetch("/api/matches", { cache: "no-store" });
      const data = (await res.json()) as { matches?: MatchWithItems[] };
      setMatches(data.matches ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadMatches();
  }, []);

  async function handleRunMatching() {
    setRunning(true);
    setNotice(null);
    try {
      const res = await fetch("/api/matches", { method: "POST" });
      const data = (await res.json()) as {
        updatedCount?: number;
        matches?: MatchWithItems[];
      };
      if (data.matches) {
        setMatches(data.matches);
      }
      setNotice(
        `Matching engine completed across active lost & found reports (${data.updatedCount ?? 0} pairs scored).`
      );
    } finally {
      setRunning(false);
    }
  }

  const filtered = matches.filter((m) => {
    if (filter === "active") return m.status !== "recovered";
    if (filter === "recovered") return m.status === "recovered";
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            Candidate Matches &amp; Explainable Scoring
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Multi-signal comparison combining category, text similarity, image evidence, campus zone proximity, and timeline.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunMatching}
          disabled={running}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60 shadow-sm cursor-pointer self-start"
        >
          <RefreshCw className={`w-4 h-4 ${running ? "animate-spin" : ""}`} />
          {running ? "Scanning Reports..." : "Re-run Matching Engine"}
        </button>
      </div>

      {/* Mandatory Security Disclaimer */}
      <div className="rounded-2xl bg-amber-50/90 border border-amber-200 p-4 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-sm text-amber-950">
          <span className="font-semibold">Investigative Triage Only:</span> A high confidence score indicates similarity across public attributes and context — it is{" "}
          <span className="font-semibold underline decoration-amber-400">
            never proof of ownership
          </span>
          . Private verification questions must be passed on the Recovery page before handover.
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-3 text-sm text-indigo-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2">
        {(
          [
            { key: "all", label: `All Matches (${matches.length})` },
            {
              key: "active",
              label: `Active (${matches.filter((m) => m.status !== "recovered").length})`,
            },
            {
              key: "recovered",
              label: `Recovered (${matches.filter((m) => m.status === "recovered").length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              filter === tab.key
                ? "bg-indigo-600 text-white border-indigo-600"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Matches List */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Loading candidate matches...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <GitCompareArrows className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-medium text-[#0F172A]">No matches in this filter.</p>
          <p className="text-xs text-slate-500">
            Submit new lost/found reports or re-run the matching engine.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {filtered.map((m) => {
            const isRecovered =
              m.status === "recovered" || m.handover_status === "handed_over";
            return (
            <div
              key={m.id}
              className={`rounded-2xl border shadow-xs p-5 sm:p-6 space-y-5 ${
                isRecovered
                  ? "bg-slate-50/70 border-slate-200"
                  : "bg-white border-slate-200"
              }`}
            >
              {/* Card Top Bar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-xs font-mono font-semibold text-slate-500">
                    {m.id}
                  </span>
                  <ConfidencePill score={m.confidence_score} />
                  <MatchStatusBadge status={m.status} />
                  <HandoverStatusBadge status={m.handover_status} />
                  {isRecovered && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Historical · Closed
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/investigations?matchId=${encodeURIComponent(m.id)}`}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shadow-2xs ${
                      isRecovered
                        ? "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                        : "bg-indigo-600 text-white hover:bg-indigo-700"
                    }`}
                  >
                    <Bot className="w-3.5 h-3.5" />
                    {isRecovered
                      ? "View Historical Audit"
                      : m.has_investigation
                        ? "View Investigation Room"
                        : "Investigate with 6 Agents"}
                  </Link>
                  <Link
                    href={`/recovery?matchId=${encodeURIComponent(m.id)}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    {isRecovered ? "Recovery Record" : "Verification & Recovery"}
                  </Link>
                </div>
              </div>

              {/* Side-by-Side Items */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { label: "Lost Report", item: m.lost_item, tone: "rose" },
                  { label: "Found Report", item: m.found_item, tone: "indigo" },
                ].map(({ label, item, tone }) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4 flex gap-3.5"
                  >
                    <div className="w-24 h-20 rounded-lg border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center">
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
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[11px] font-bold uppercase ${
                            tone === "rose" ? "text-rose-600" : "text-indigo-600"
                          }`}
                        >
                          {label} · {item.id}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600">
                          {item.category}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-[#0F172A] mt-0.5">
                        {item.title}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                        {item.description}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {item.location}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {item.occurred_at.replace("T", " ")}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Explainable Breakdown & Reasons */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-1">
                <div className="lg:col-span-6 space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Explainable Score Breakdown
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ScoreBar label="Category Match" value={m.score_breakdown.categoryScore} />
                    <ScoreBar label="Text & Attribute Similarity" value={m.score_breakdown.textScore} />
                    <ScoreBar label="Campus Location Proximity" value={m.score_breakdown.locationScore} />
                    <ScoreBar label="Time Consistency" value={m.score_breakdown.timeScore} />
                    <div className="sm:col-span-2">
                      <ScoreBar
                        label="Image Similarity (when both have images)"
                        value={m.score_breakdown.imageScore}
                        muted={m.score_breakdown.imageScore === null}
                      />
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Why This Match Was Flagged
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {m.reasons.map((reason, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 rounded-lg bg-slate-50 border border-slate-200/70 px-3 py-2"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                        <span>{reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          );
          })}
        </div>
      )}
    </div>
  );
}
