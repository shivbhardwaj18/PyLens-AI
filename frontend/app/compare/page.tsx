"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import AuthGuard from "@/components/AuthGuard";
import SeverityBadge from "@/components/SeverityBadge";
import { AnalysisComparison, AnalysisSummary, api, ApiError } from "@/lib/api";

function formatDelta(val: number, suffix = "", invertGood = false) {
  const sign = val > 0 ? "+" : "";
  const isGood = invertGood ? val < 0 : val > 0;
  const isBad = invertGood ? val > 0 : val < 0;
  const color = isGood ? "text-emerald-700" : isBad ? "text-red-700" : "text-navy-500";
  return (
    <span className={`font-mono font-semibold ${color}`}>
      {sign}
      {val}
      {suffix}
    </span>
  );
}

function CompareContent() {
  const searchParams = useSearchParams();
  const [analyses, setAnalyses] = useState<AnalysisSummary[]>([]);
  const [beforeId, setBeforeId] = useState("");
  const [afterId, setAfterId] = useState("");
  const [comparison, setComparison] = useState<AnalysisComparison | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const completed = useMemo(
    () => analyses.filter((a) => a.status === "COMPLETED"),
    [analyses]
  );

  useEffect(() => {
    api
      .listAnalyses()
      .then((data) => {
        setAnalyses(data);
        const done = data.filter((a) => a.status === "COMPLETED");
        const qpBefore = searchParams.get("before");
        const qpAfter = searchParams.get("after");
        if (qpBefore && done.some((a) => a.id === qpBefore)) {
          setBeforeId(qpBefore);
        } else if (done.length >= 2) {
          setBeforeId(done[1].id);
        }
        if (qpAfter && done.some((a) => a.id === qpAfter)) {
          setAfterId(qpAfter);
        } else if (done.length >= 1) {
          const fallbackAfter = done.find((a) => a.id !== qpBefore) || done[0];
          setAfterId(fallbackAfter.id);
        }
        setLoadingList(false);
      })
      .catch(() => setLoadingList(false));
  }, [searchParams]);

  useEffect(() => {
    if (!beforeId || !afterId) return;
    let active = true;
    setComparing(true);
    setError(null);
    api
      .compareAnalyses(beforeId, afterId)
      .then((res) => {
        if (active) setComparison(res);
      })
      .catch((err) => {
        if (active) {
          setComparison(null);
          setError(err instanceof ApiError ? err.message : "Could not compare selected analyses.");
        }
      })
      .finally(() => {
        if (active) setComparing(false);
      });
    return () => {
      active = false;
    };
  }, [beforeId, afterId]);

  const subScoreChartData = useMemo(() => {
    if (!comparison) return [];
    return Object.keys(comparison.sub_score_diffs).map((dim) => ({
      dimension: dim.charAt(0).toUpperCase() + dim.slice(1),
      Before: comparison.before.sub_scores[dim] ?? 0,
      After: comparison.after.sub_scores[dim] ?? 0,
    }));
  }, [comparison]);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-navy-900">Compare Results</h1>
        <p className="mt-1 text-sm text-navy-500">
          Select two completed analyses from your history to measure quality and risk changes.
        </p>
      </div>

      {loadingList ? (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-sm text-navy-500 shadow-sm">
          Loading your completed analyses…
        </div>
      ) : completed.length < 2 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-12 text-center shadow-sm">
          <p className="font-medium text-navy-900">At least two completed analyses are required.</p>
          <p className="mt-1 text-sm text-navy-500">
            Run two analyses (for example, risky vs. refactored Python code) to compare them side by side.
          </p>
          <Link
            href="/analyze"
            className="mt-4 inline-block rounded-md bg-brand-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
          >
            Analyze Python code
          </Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-navy-500">
                Before (Baseline)
              </label>
              <select
                value={beforeId}
                onChange={(e) => setBeforeId(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy-900 outline-none focus:border-brand-600"
              >
                {completed.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.filename} — {a.quality_score}/100 ({new Date(a.created_at).toLocaleString()})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-navy-500">
                After (Current)
              </label>
              <select
                value={afterId}
                onChange={(e) => setAfterId(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy-900 outline-none focus:border-brand-600"
              >
                {completed.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.filename} — {a.quality_score}/100 ({new Date(a.created_at).toLocaleString()})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          {comparing && (
            <div className="mt-4 rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-navy-500">
              Computing PyLens AI comparison…
            </div>
          )}

          {comparison && !comparing && (
            <>
              <div
                className={`mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-6 py-4 shadow-sm ${
                  comparison.outcome === "improved"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : comparison.outcome === "declined"
                    ? "border-red-200 bg-red-50 text-red-900"
                    : "border-slate-200 bg-white text-navy-900"
                }`}
              >
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wide">
                    Comparison Outcome
                  </span>
                  <p className="mt-0.5 font-display text-lg font-semibold">
                    {comparison.outcome === "improved"
                      ? "Code quality improved"
                      : comparison.outcome === "declined"
                      ? "Code quality declined"
                      : "Code quality unchanged"}
                  </p>
                </div>
                <div className="font-mono text-sm">
                  Quality delta: {formatDelta(comparison.quality_score_diff, " pts")}
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-navy-500">
                    Quality Score
                  </p>
                  <p className="mt-2 font-mono text-sm text-navy-500">
                    {comparison.before.quality_score} →{" "}
                    <span className="text-lg font-semibold text-navy-900">
                      {comparison.after.quality_score}
                    </span>
                  </p>
                  <p className="mt-1 text-xs">
                    Diff: {formatDelta(comparison.quality_score_diff)}
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-navy-500">
                    Defect Risk
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <SeverityBadge severity={comparison.before.risk_level} />
                    <span className="text-navy-400">→</span>
                    <SeverityBadge severity={comparison.after.risk_level} />
                  </div>
                  <p className="mt-2 text-xs text-navy-500">
                    {comparison.before.risk_score} → {comparison.after.risk_score} (
                    {formatDelta(comparison.risk_score_diff, "", true)})
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-navy-500">
                    Code Smells
                  </p>
                  <p className="mt-2 font-mono text-sm text-navy-500">
                    {comparison.before.smell_count} →{" "}
                    <span className="text-lg font-semibold text-navy-900">
                      {comparison.after.smell_count}
                    </span>
                  </p>
                  <p className="mt-1 text-xs">
                    Diff: {formatDelta(comparison.smell_count_diff, "", true)}
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-navy-500">
                    Security Findings
                  </p>
                  <p className="mt-2 font-mono text-sm text-navy-500">
                    {comparison.before.security_count} →{" "}
                    <span className="text-lg font-semibold text-navy-900">
                      {comparison.after.security_count}
                    </span>
                  </p>
                  <p className="mt-1 text-xs">
                    Diff: {formatDelta(comparison.security_count_diff, "", true)}
                  </p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="mb-4 text-sm font-semibold text-navy-900">
                    Sub-score breakdown
                  </h2>
                  <div className="divide-y divide-slate-200">
                    {Object.entries(comparison.sub_score_diffs).map(([dim, diff]) => (
                      <div key={dim} className="flex items-center justify-between py-3 text-sm">
                        <span className="font-medium capitalize text-navy-800">{dim}</span>
                        <div className="flex items-center gap-4 font-mono text-xs">
                          <span className="text-navy-500">
                            {comparison.before.sub_scores[dim] ?? 0} →{" "}
                            {comparison.after.sub_scores[dim] ?? 0}
                          </span>
                          {formatDelta(diff)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="mb-4 text-sm font-semibold text-navy-900">
                    Before vs. After sub-scores
                  </h2>
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={subScoreChartData}>
                      <CartesianGrid stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="dimension" stroke="#64748b" fontSize={12} />
                      <YAxis domain={[0, 100]} stroke="#64748b" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          background: "#ffffff",
                          border: "1px solid #e2e8f0",
                          borderRadius: "8px",
                          fontSize: 12,
                        }}
                      />
                      <Legend />
                      <Bar dataKey="Before" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="After" fill="#4338ca" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

export default function ComparePage() {
  return (
    <AuthGuard>
      <Suspense
        fallback={
          <div className="flex h-64 items-center justify-center text-sm text-navy-500">
            Loading comparison workspace…
          </div>
        }
      >
        <CompareContent />
      </Suspense>
    </AuthGuard>
  );
}
