"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Upload,
  MapPin,
  Clock,
  Lock,
  CheckCircle2,
  AlertCircle,
  GitCompareArrows,
  ImageIcon,
  Loader2,
} from "lucide-react";
import { CAMPUS_LOCATION_OPTIONS } from "@/lib/campusLocations";
import type { ItemCategory, PublicItem, ReportType } from "@/lib/types";
import { ItemStatusBadge } from "./Badges";

const CATEGORIES: ItemCategory[] = [
  "Wallet & IDs",
  "Electronics",
  "Keys & Access",
  "Bags & Backpacks",
  "Bottles & Accessories",
  "Books & Academics",
  "Eyewear & Apparel",
  "Other",
];

export function ReportForm({ reportType }: { reportType: ReportType }) {
  const isLost = reportType === "lost";
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ItemCategory>("Wallet & IDs");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState(CAMPUS_LOCATION_OPTIONS[0]);
  const [occurredAt, setOccurredAt] = useState("2026-12-09T11:30");
  const [reporterName, setReporterName] = useState("");
  const [reporterContact, setReporterContact] = useState("");
  const [privateSecret, setPrivateSecret] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    item: PublicItem;
    matchesCreatedOrUpdated: number;
  } | null>(null);
  const [recentItems, setRecentItems] = useState<PublicItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  async function fetchItems() {
    try {
      const res = await fetch(`/api/items?type=${reportType}`, { cache: "no-store" });
      const data = (await res.json()) as { items?: PublicItem[] };
      if (data.items) setRecentItems(data.items);
    } catch {
      // ignore transient error
    } finally {
      setLoadingList(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch(`/api/items?type=${reportType}`, { cache: "no-store" })
      .then((res) => res.json() as Promise<{ items?: PublicItem[] }>)
      .then((data) => {
        if (active && data.items) setRecentItems(data.items);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, [reportType]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setImageFile(file);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    if (file) {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("report_type", reportType);
      formData.append("title", title);
      formData.append("category", category);
      formData.append("description", description);
      formData.append("location", location);
      formData.append("occurred_at", occurredAt);
      formData.append("reporter_name", reporterName || "Campus Reporter");
      formData.append("reporter_contact", reporterContact || "campus@campus.edu");
      formData.append("private_secret", privateSecret);
      if (imageFile) {
        formData.append("image", imageFile);
      }

      const res = await fetch("/api/items", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as {
        item?: PublicItem;
        matchesCreatedOrUpdated?: number;
        error?: string;
      };

      if (!res.ok || !json.item) {
        throw new Error(json.error || "Failed to save report.");
      }

      setCreatedResult({
        item: json.item,
        matchesCreatedOrUpdated: json.matchesCreatedOrUpdated ?? 0,
      });

      setTitle("");
      setDescription("");
      setPrivateSecret("");
      setImageFile(null);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }

      await fetchItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit report.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border mb-2 ${
              isLost
                ? "bg-rose-50 text-rose-700 border-rose-200"
                : "bg-indigo-50 text-indigo-700 border-indigo-200"
            }`}
          >
            {isLost ? "Lost Item Intake" : "Found Item Intake"}
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            {isLost ? "Report a Lost Item" : "Report a Found Item"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isLost
              ? "Log what went missing. CampusTrace AI immediately scans found intake records for probable matches."
              : "Log an item turned in or found on campus. Hold back private identifying details for ownership verification."}
          </p>
        </div>
        <Link
          href="/matches"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-medium text-[#0F172A] hover:bg-slate-50 shadow-2xs self-start"
        >
          <GitCompareArrows className="w-4 h-4 text-indigo-600" />
          View Matches
        </Link>
      </div>

      {/* Confirmation Banner */}
      {createdResult && (
        <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-emerald-950">
                Report {createdResult.item.id} saved &amp; persisted to SQLite
              </h2>
              <p className="text-sm text-emerald-800 mt-0.5">
                &ldquo;{createdResult.item.title}&rdquo; was recorded at{" "}
                <span className="font-medium">{createdResult.item.location}</span>. Matching engine evaluated{" "}
                <span className="font-semibold">{createdResult.matchesCreatedOrUpdated}</span> candidate match pair(s).
              </p>
            </div>
          </div>
          <Link
            href="/matches"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 shrink-0"
          >
            Inspect Matches
          </Link>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 flex items-center gap-3 text-sm text-rose-800">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form Card */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="title"
                className="block text-sm font-semibold text-[#0F172A] mb-1.5"
              >
                Item Title *
              </label>
              <input
                id="title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  isLost
                    ? "e.g., Black Leather Bifold Wallet"
                    : "e.g., Black Bifold Wallet Found Near Library"
                }
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div>
              <label
                htmlFor="category"
                className="block text-sm font-semibold text-[#0F172A] mb-1.5"
              >
                Category *
              </label>
              <select
                id="category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F172A] bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="occurredAt"
                className="block text-sm font-semibold text-[#0F172A] mb-1.5"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  {isLost ? "Last Seen Date & Time *" : "Found Date & Time *"}
                </span>
              </label>
              <input
                id="occurredAt"
                type="datetime-local"
                required
                value={occurredAt}
                onChange={(e) => setOccurredAt(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="location"
                className="block text-sm font-semibold text-[#0F172A] mb-1.5"
              >
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  {isLost ? "Last-Seen Campus Location *" : "Found Campus Location *"}
                </span>
              </label>
              <input
                id="location"
                list="campus-location-presets"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Select or type exact building / room / landmark"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
              <datalist id="campus-location-presets">
                {CAMPUS_LOCATION_OPTIONS.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CAMPUS_LOCATION_OPTIONS.slice(0, 4).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setLocation(preset)}
                    className={`text-[11px] px-2.5 py-1 rounded-full border transition-colors ${
                      location === preset
                        ? "bg-indigo-50 border-indigo-200 text-indigo-700 font-medium"
                        : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="description"
                className="block text-sm font-semibold text-[#0F172A] mb-1.5"
              >
                Public Description *
              </label>
              <textarea
                id="description"
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe visible color, material, brand, size, and general condition (omit secret ownership proofs here)."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div className="sm:col-span-2 rounded-xl bg-indigo-50/60 border border-indigo-100 p-4">
              <label
                htmlFor="privateSecret"
                className="flex items-center gap-2 text-sm font-semibold text-[#0F172A] mb-1"
              >
                <Lock className="w-4 h-4 text-indigo-600" />
                {isLost
                  ? "Private Ownership Proof (Hidden from Public)"
                  : "Private Held-Back Detail (Hidden from Public)"}
              </label>
              <p className="text-xs text-slate-600 mb-2">
                Stored strictly server-side. The Verification Agent uses this to test claimants without revealing answers.
              </p>
              <input
                id="privateSecret"
                value={privateSecret}
                onChange={(e) => setPrivateSecret(e.target.value)}
                placeholder="e.g., Mountain sticker inside ID flap, engraving 'JP-2026', or receipt #409"
                className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div>
              <label
                htmlFor="reporterName"
                className="block text-sm font-semibold text-[#0F172A] mb-1.5"
              >
                {isLost ? "Your Name" : "Finder / Desk Name"}
              </label>
              <input
                id="reporterName"
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                placeholder={isLost ? "e.g., Alex Rivera" : "e.g., Library Security Desk"}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div>
              <label
                htmlFor="reporterContact"
                className="block text-sm font-semibold text-[#0F172A] mb-1.5"
              >
                Campus Email (Private)
              </label>
              <input
                id="reporterContact"
                type="email"
                value={reporterContact}
                onChange={(e) => setReporterContact(e.target.value)}
                placeholder="name@campus.edu"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            {/* Image Upload */}
            <div className="sm:col-span-2">
              <label
                htmlFor="imageUpload"
                className="block text-sm font-semibold text-[#0F172A] mb-1.5"
              >
                Item Photo / Reference Image
              </label>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/70">
                <label
                  htmlFor="imageUpload"
                  className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-300 text-sm font-medium text-[#0F172A] hover:bg-slate-50 shadow-2xs"
                >
                  <Upload className="w-4 h-4 text-indigo-600" />
                  {imageFile ? "Replace Image" : "Upload Image"}
                </label>
                <input
                  id="imageUpload"
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="sr-only"
                />
                <div className="text-xs text-slate-500">
                  {imageFile ? (
                    <span className="font-medium text-[#0F172A]">
                      {imageFile.name} ({(imageFile.size / 1024).toFixed(1)} KB)
                    </span>
                  ) : (
                    "PNG, JPG, WEBP, or SVG up to 8 MB. Inspected by Vision Agent."
                  )}
                </div>
              </div>

              {previewUrl && (
                <div className="mt-3 relative inline-block rounded-xl overflow-hidden border border-slate-200 bg-white p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="Uploaded preview"
                    className="h-36 w-52 object-cover rounded-lg"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60 shadow-sm cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving &amp; Running Matching...
                </>
              ) : isLost ? (
                "Submit Lost Report & Scan Matches"
              ) : (
                "Submit Found Report & Scan Matches"
              )}
            </button>
          </div>
        </form>

        {/* Recent Reports Column */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#0F172A]">
                Recent {isLost ? "Lost" : "Found"} Reports ({recentItems.length})
              </h2>
              <span className="text-xs text-slate-500">Persisted in SQLite</span>
            </div>

            {loadingList ? (
              <div className="py-10 text-center text-sm text-slate-500">
                Loading reports...
              </div>
            ) : recentItems.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                No {reportType} reports logged yet.
              </div>
            ) : (
              <div className="space-y-3 max-h-[680px] overflow-y-auto pr-1">
                {recentItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex gap-3.5 p-3.5 rounded-xl border border-slate-200/90 bg-slate-50/50 hover:bg-white transition-colors"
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
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono font-semibold text-indigo-600">
                          {item.id}
                        </span>
                        <ItemStatusBadge status={item.status} />
                      </div>
                      <h3 className="text-sm font-semibold text-[#0F172A] truncate mt-0.5">
                        {item.title}
                      </h3>
                      <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">
                        {item.description}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                        <span>{item.location}</span>
                        {item.has_private_secret && (
                          <span className="inline-flex items-center gap-1 text-indigo-600 font-medium">
                            <Lock className="w-3 h-3" />
                            Secret Protected
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
