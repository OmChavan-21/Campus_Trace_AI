"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  FileWarning,
  PackageCheck,
  GitCompareArrows,
  ShieldCheck,
  RotateCcw,
  ArrowRight,
  Sparkles,
  Bot,
  MapPin,
  ImageIcon,
  RefreshCw,
} from "lucide-react";
import { ConfidencePill, ItemStatusBadge, MatchStatusBadge } from "@/components/Badges";
import type { DashboardSummary } from "@/lib/types";

export default function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  async function loadDashboard() {
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      const data = (await res.json()) as DashboardSummary;
      setSummary(data);
    } catch {
      // handled in UI
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/dashboard", { cache: "no-store" })
      .then((res) => res.json() as Promise<DashboardSummary>)
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleResetDemo() {
    setBusyAction("reset");
    setBanner(null);
    try {
      const res = await fetch("/api/demo/reset", { method: "POST" });
      if (!res.ok) {
        setBanner(`Demo reset failed (HTTP ${res.status}).`);
        return;
      }
      const data = (await res.json()) as {
        message?: string;
        summary?: DashboardSummary;
      };
      if (data.summary) {
        setSummary(data.summary);
        setBanner(
          "Demo dataset reset to 12 realistic campus items (including the Black Leather Wallet near Main Library) and matching re-run."
        );
      }
    } catch {
      setBanner("Could not reach server to reset demo data.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRunMatching() {
    setBusyAction("match");
    setBanner(null);
    try {
      const res = await fetch("/api/matches", { method: "POST" });
      if (!res.ok) {
        setBanner(`Matching scan failed (HTTP ${res.status}).`);
        return;
      }
      const data = (await res.json()) as { updatedCount?: number };
      await loadDashboard();
      setBanner(
        `Matching engine completed scan across open items (${data.updatedCount ?? 0} match pairs evaluated).`
      );
    } catch {
      setBanner("Could not reach server to run matching.");
    } finally {
      setBusyAction(null);
    }
  }

  if (loading || !summary) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 rounded-2xl bg-white border border-slate-200" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 rounded-2xl bg-white border border-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  const kpis = [
    {
      label: "Total Lost Items",
      value: summary.counts.totalLost,
      sub: "Reported missing on campus",
      icon: FileWarning,
      accent: "text-rose-600 bg-rose-50 border-rose-100",
    },
    {
      label: "Found Items",
      value: summary.counts.totalFound,
      sub: "Logged at campus desks",
      icon: PackageCheck,
      accent: "text-indigo-600 bg-indigo-50 border-indigo-100",
    },
    {
      label: "Potential Matches",
      value: summary.counts.potentialMatches,
      sub: `${summary.counts.investigationsRun} agent investigations run`,
      icon: GitCompareArrows,
      accent: "text-amber-600 bg-amber-50 border-amber-100",
    },
    {
      label: "Recovered Items",
      value: summary.counts.recoveredItems,
      sub: `${summary.counts.verifiedReady} verified ready for pickup`,
      icon: ShieldCheck,
      accent: "text-emerald-600 bg-emerald-50 border-emerald-100",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-medium text-slate-600 shadow-2xs mb-2">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
            <span>{summary.aiStatus.providerLabel}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            Campus Investigation Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Coordinate intake, multi-agent match triage, private ownership verification, and custody handovers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/report-lost"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-[#0F172A] hover:bg-slate-50 shadow-2xs"
          >
            <FileWarning className="w-4 h-4 text-rose-600" />
            Report Lost
          </Link>
          <Link
            href="/report-found"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 shadow-sm"
          >
            <PackageCheck className="w-4 h-4" />
            Report Found
          </Link>
          <button
            type="button"
            onClick={handleRunMatching}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 text-indigo-600 ${
                busyAction === "match" ? "animate-spin" : ""
              }`}
            />
            Run Matching
          </button>
          <button
            type="button"
            onClick={handleResetDemo}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-slate-500" />
            Reset Demo
          </button>
        </div>
      </div>

      {banner && (
        <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-3 text-sm text-indigo-900 flex items-center justify-between gap-4">
          <span>{banner}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:shadow-sm transition-shadow"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {kpi.label}
                </span>
                <div className={`p-2 rounded-xl border ${kpi.accent}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 text-3xl font-bold tracking-tight text-[#0F172A]">
                {kpi.value}
              </div>
              <div className="mt-1 text-xs text-slate-500">{kpi.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Main Two-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Active Match Candidates */}
        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-[#0F172A]">
                Priority Match Candidates
              </h2>
              <p className="text-xs text-slate-500">
                Explainable triage scores — verification required before handover.
              </p>
            </div>
            <Link
              href="/matches"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              All Matches
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-3">
            {summary.topMatches.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-slate-200 p-4 bg-slate-50/40 hover:bg-white transition-colors"
              >
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 mb-2.5">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <ConfidencePill score={m.confidence_score} />
                    <MatchStatusBadge status={m.status} />
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Link
                      href={`/investigations?matchId=${encodeURIComponent(m.id)}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100 whitespace-nowrap"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      Investigate
                    </Link>
                    <Link
                      href={`/recovery?matchId=${encodeURIComponent(m.id)}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      Recovery
                    </Link>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div className="flex items-center gap-2.5">
                    {m.lost_item.image_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={m.lost_item.image_url}
                        alt={m.lost_item.title}
                        className="w-12 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-10 rounded-lg border border-slate-200 bg-white flex items-center justify-center shrink-0">
                        <ImageIcon className="w-4 h-4 text-slate-300" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-rose-600 uppercase">
                        Lost · {m.lost_item.id}
                      </div>
                      <div className="font-semibold text-[#0F172A] truncate">
                        {m.lost_item.title}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {m.lost_item.location}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {m.found_item.image_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={m.found_item.image_url}
                        alt={m.found_item.title}
                        className="w-12 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-10 rounded-lg border border-slate-200 bg-white flex items-center justify-center shrink-0">
                        <ImageIcon className="w-4 h-4 text-slate-300" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-indigo-600 uppercase">
                        Found · {m.found_item.id}
                      </div>
                      <div className="font-semibold text-[#0F172A] truncate">
                        {m.found_item.title}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {m.found_item.location}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Recent Intake Feed */}
        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-[#0F172A]">
                Recent Campus Intake
              </h2>
              <p className="text-xs text-slate-500">
                Latest lost &amp; found items stored in SQLite
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {summary.recentItems.map((item) => (
              <div
                key={item.id}
                className="flex items-start gap-3 p-3 rounded-xl border border-slate-200/80 bg-slate-50/40"
              >
                <div className="w-14 h-12 rounded-lg border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center">
                  {item.image_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={item.image_url}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="w-4 h-4 text-slate-300" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-semibold uppercase ${
                        item.report_type === "lost"
                          ? "text-rose-600"
                          : "text-indigo-600"
                      }`}
                    >
                      {item.report_type} · {item.id}
                    </span>
                    <ItemStatusBadge status={item.status} />
                  </div>
                  <div className="text-sm font-semibold text-[#0F172A] truncate mt-0.5">
                    {item.title}
                  </div>
                  <div className="flex items-center gap-1 text-xs text-slate-500 mt-0.5 truncate">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span className="truncate">{item.location}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
