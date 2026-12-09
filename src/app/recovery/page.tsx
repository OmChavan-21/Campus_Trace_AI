"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  ShieldCheck,
  Lock,
  Unlock,
  CheckCircle2,
  XCircle,
  MapPin,
  Bot,
  PackageCheck,
  Loader2,
  ImageIcon,
} from "lucide-react";
import { ConfidencePill, HandoverStatusBadge } from "@/components/Badges";
import type { HandoverStatus, RecoveryCasePublic } from "@/lib/types";

function RecoveryInner() {
  const searchParams = useSearchParams();
  const initialMatchId = searchParams.get("matchId") || "";

  const [cases, setCases] = useState<RecoveryCasePublic[]>([]);
  const [selectedId, setSelectedId] = useState<string>(initialMatchId);
  const [loading, setLoading] = useState(true);

  const [claimantName, setClaimantName] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [verifying, setVerifying] = useState(false);

  const [custodyLocation, setCustodyLocation] = useState("");
  const [handoverNotes, setHandoverNotes] = useState("");
  const [updatingHandover, setUpdatingHandover] = useState(false);
  const [actionMessage, setActionMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/recovery", { cache: "no-store" })
      .then((res) => res.json() as Promise<{ cases?: RecoveryCasePublic[] }>)
      .then((data) => {
        if (!active) return;
        const list = data.cases ?? [];
        setCases(list);
        const target =
          list.find((c) => c.match_id === initialMatchId) || list[0] || null;
        if (target) {
          setSelectedId(target.match_id);
          setClaimantName(target.claimant_name || target.lost_item.reporter_name || "");
          setCustodyLocation(target.custody_location);
          setHandoverNotes(target.notes || "");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialMatchId]);

  const activeCase = cases.find((c) => c.match_id === selectedId) ?? null;

  function handleSelectCase(c: RecoveryCasePublic) {
    setSelectedId(c.match_id);
    setAnswers({});
    setActionMessage(null);
    setClaimantName(c.claimant_name || c.lost_item.reporter_name || "");
    setCustodyLocation(c.custody_location);
    setHandoverNotes(c.notes || "");
  }

  async function handleSubmitVerification(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCase) return;
    setVerifying(true);
    setActionMessage(null);
    try {
      const res = await fetch(
        `/api/recovery/${encodeURIComponent(activeCase.match_id)}/verify`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ claimantName, answers }),
        }
      );
      const data = (await res.json()) as {
        passed?: boolean;
        feedback?: string;
        recoveryCase?: RecoveryCasePublic;
        error?: string;
      };
      if (!res.ok || !data.recoveryCase) {
        throw new Error(data.error || "Verification request failed.");
      }

      setCases((prev) =>
        prev.map((c) =>
          c.match_id === data.recoveryCase!.match_id ? data.recoveryCase! : c
        )
      );
      setActionMessage({
        type: data.passed ? "success" : "error",
        text: data.feedback || (data.passed ? "Verified!" : "Verification failed."),
      });
    } catch (err) {
      setActionMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to submit verification.",
      });
    } finally {
      setVerifying(false);
    }
  }

  async function handleUpdateHandover(nextStatus: HandoverStatus) {
    if (!activeCase) return;
    setUpdatingHandover(true);
    setActionMessage(null);
    try {
      const res = await fetch(
        `/api/recovery/${encodeURIComponent(activeCase.match_id)}/handover`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            handoverStatus: nextStatus,
            custodyLocation,
            notes: handoverNotes,
          }),
        }
      );
      const data = (await res.json()) as {
        recoveryCase?: RecoveryCasePublic;
        error?: string;
      };
      if (!res.ok || !data.recoveryCase) {
        throw new Error(data.error || "Handover update rejected.");
      }
      setCases((prev) =>
        prev.map((c) =>
          c.match_id === data.recoveryCase!.match_id ? data.recoveryCase! : c
        )
      );
      setActionMessage({
        type: "success",
        text:
          nextStatus === "handed_over"
            ? "Handover confirmed! Both lost & found records are now marked Recovered."
            : "Recovery custody status updated.",
      });
    } catch (err) {
      setActionMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Could not update handover status.",
      });
    } finally {
      setUpdatingHandover(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 mb-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            Private Ownership Gate &amp; Handover
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            Recovery &amp; Verification Center
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Verify ownership using private challenge questions before authorizing physical campus handover.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Loading recovery cases...
        </div>
      ) : cases.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          No candidate recovery cases available yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Case Selector Sidebar */}
          <div className="lg:col-span-4 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
              Recovery Queue ({cases.length})
            </div>
            <div className="space-y-2.5">
              {cases.map((c) => {
                const isSelected = c.match_id === activeCase?.match_id;
                return (
                  <button
                    key={c.match_id}
                    type="button"
                    onClick={() => handleSelectCase(c)}
                    className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? "bg-white border-indigo-500 ring-2 ring-indigo-500/15 shadow-xs"
                        : "bg-white border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-[11px] font-mono font-semibold text-slate-500">
                        {c.lost_item.id} ↔ {c.found_item.id}
                      </span>
                      <span className="text-xs font-bold text-indigo-700">
                        {c.confidence_score}%
                      </span>
                    </div>
                    <div className="text-sm font-bold text-[#0F172A] truncate">
                      {c.lost_item.title}
                    </div>
                    <div className="mt-2">
                      <HandoverStatusBadge status={c.handover_status} />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Case Verification + Handover Workspace */}
          {activeCase && (
            <div className="lg:col-span-8 space-y-5">
              {/* Case Summary */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <ConfidencePill score={activeCase.confidence_score} />
                    <HandoverStatusBadge status={activeCase.handover_status} />
                  </div>
                  <Link
                    href={`/investigations?matchId=${encodeURIComponent(activeCase.match_id)}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    Inspect in Investigation Room
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { label: "Lost Report", item: activeCase.lost_item },
                    { label: "Found Report", item: activeCase.found_item },
                  ].map(({ label, item }) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80"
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
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold uppercase text-slate-500">
                          {label} · {item.id}
                        </div>
                        <div className="text-sm font-bold text-[#0F172A] truncate">
                          {item.title}
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          {item.location}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Progress Stepper */}
                <div className="grid grid-cols-3 gap-2 pt-2">
                  {[
                    {
                      step: "1. Match Flagged",
                      done: true,
                    },
                    {
                      step: "2. Ownership Verified",
                      done: activeCase.verification_passed,
                    },
                    {
                      step: "3. Handed Over",
                      done: activeCase.handover_status === "handed_over",
                    },
                  ].map((s) => (
                    <div
                      key={s.step}
                      className={`rounded-xl px-3 py-2 text-xs font-semibold border text-center ${
                        s.done
                          ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                          : "bg-slate-50 border-slate-200 text-slate-500"
                      }`}
                    >
                      {s.step}
                    </div>
                  ))}
                </div>
              </div>

              {actionMessage && (
                <div
                  className={`rounded-xl p-4 border flex items-start gap-3 text-sm ${
                    actionMessage.type === "success"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                      : "bg-rose-50 border-rose-200 text-rose-900"
                  }`}
                >
                  {actionMessage.type === "success" ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <span>{actionMessage.text}</span>
                </div>
              )}

              {/* Step A: Private Ownership Verification */}
              <form
                onSubmit={handleSubmitVerification}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {activeCase.verification_passed ? (
                      <Unlock className="w-5 h-5 text-emerald-600" />
                    ) : (
                      <Lock className="w-5 h-5 text-indigo-600" />
                    )}
                    <div>
                      <h2 className="text-base font-bold text-[#0F172A]">
                        Private Ownership Verification
                      </h2>
                      <p className="text-xs text-slate-500">
                        Expected answers are stored strictly server-side and never exposed publicly.
                      </p>
                    </div>
                  </div>
                  <span className="text-xs text-slate-500">
                    Attempts: {activeCase.verification_attempts}
                  </span>
                </div>

                {activeCase.verification_feedback && (
                  <div
                    className={`rounded-xl px-3.5 py-2.5 text-xs font-medium border ${
                      activeCase.verification_passed
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                        : "bg-amber-50 border-amber-200 text-amber-900"
                    }`}
                  >
                    {activeCase.verification_feedback}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="claimantName"
                    className="block text-xs font-semibold text-[#0F172A] mb-1"
                  >
                    Claimant Full Name
                  </label>
                  <input
                    id="claimantName"
                    required
                    value={claimantName}
                    onChange={(e) => setClaimantName(e.target.value)}
                    disabled={activeCase.handover_status === "handed_over"}
                    placeholder="Enter claimant name"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-[#0F172A] disabled:bg-slate-50"
                  />
                </div>

                <div className="space-y-3">
                  {activeCase.questions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-1.5"
                    >
                      <label
                        htmlFor={q.id}
                        className="block text-sm font-semibold text-[#0F172A]"
                      >
                        {idx + 1}. {q.prompt}
                      </label>
                      <p className="text-[11px] text-slate-500">{q.hint}</p>
                      <input
                        id={q.id}
                        required={q.required}
                        disabled={activeCase.handover_status === "handed_over"}
                        value={answers[q.id] || ""}
                        onChange={(e) =>
                          setAnswers((prev) => ({
                            ...prev,
                            [q.id]: e.target.value,
                          }))
                        }
                        placeholder="Enter private verification detail..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A] disabled:bg-slate-100"
                      />
                    </div>
                  ))}
                </div>

                {activeCase.handover_status !== "handed_over" && (
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={verifying}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                    >
                      {verifying ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Checking Private Evidence...
                        </>
                      ) : activeCase.verification_passed ? (
                        "Re-verify Ownership Answers"
                      ) : (
                        "Verify Ownership"
                      )}
                    </button>
                  </div>
                )}
              </form>

              {/* Step B: Recovery Coordinator Handover */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[#0F172A]">
                      Recovery Coordinator Handover
                    </h2>
                    <p className="text-xs text-slate-500">
                      Custody release is strictly gated on passing ownership verification.
                    </p>
                  </div>
                  <HandoverStatusBadge status={activeCase.handover_status} />
                </div>

                {!activeCase.verification_passed && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 flex items-center gap-2.5">
                    <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      Handover controls are locked. Complete the Private Ownership Verification form above before releasing this item.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="custodyLocation"
                      className="block text-xs font-semibold text-[#0F172A] mb-1"
                    >
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        Pickup / Custody Desk
                      </span>
                    </label>
                    <input
                      id="custodyLocation"
                      value={custodyLocation}
                      onChange={(e) => setCustodyLocation(e.target.value)}
                      disabled={
                        !activeCase.verification_passed ||
                        activeCase.handover_status === "handed_over"
                      }
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-[#0F172A] disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="handoverNotes"
                      className="block text-xs font-semibold text-[#0F172A] mb-1"
                    >
                      Handover / ID Check Notes
                    </label>
                    <input
                      id="handoverNotes"
                      value={handoverNotes}
                      onChange={(e) => setHandoverNotes(e.target.value)}
                      disabled={
                        !activeCase.verification_passed ||
                        activeCase.handover_status === "handed_over"
                      }
                      placeholder="e.g., Verified campus photo ID at desk"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-[#0F172A] disabled:bg-slate-50"
                    />
                  </div>
                </div>

                {activeCase.handed_over_at && (
                  <div className="text-xs text-emerald-700 font-medium">
                    Handed over on {new Date(activeCase.handed_over_at).toLocaleString()}
                  </div>
                )}

                {activeCase.handover_status !== "handed_over" && (
                  <div className="flex flex-wrap justify-end gap-3 pt-1">
                    <button
                      type="button"
                      disabled={!activeCase.verification_passed || updatingHandover}
                      onClick={() => handleUpdateHandover("handed_over")}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {updatingHandover ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <PackageCheck className="w-4 h-4" />
                      )}
                      Confirm Handover &amp; Mark Recovered
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function RecoveryPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Loading Recovery Center...
        </div>
      }
    >
      <RecoveryInner />
    </Suspense>
  );
}
