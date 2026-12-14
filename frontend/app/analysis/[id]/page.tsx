"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import AuthGuard from "@/components/AuthGuard";
import ScoreDial from "@/components/ScoreDial";
import SeverityBadge from "@/components/SeverityBadge";
import { AnalysisDetail, api } from "@/lib/api";

const RISK_COLORS: Record<string, string> = {
  LOW: "#2563eb",
  MEDIUM: "#d97706",
  HIGH: "#dc2626",
  CRITICAL: "#991b1b",
};

function SubScoreBar({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="font-medium text-navy-700">{label}</span>
        <span className="font-mono font-semibold text-navy-900">{value}/100</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className="h-full rounded-full bg-brand-600 transition-all"
          style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        />
      </div>
    </div>
  );
}

export default function AnalysisResultsPage() {
  const params = useParams<{ id: string }>();
  const [analysis, setAnalysis] = useState<AnalysisDetail | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      try {
        const detail = await api.getAnalysis(params.id);
        if (cancelled) return;
        setAnalysis(detail);
        if (detail.status === "COMPLETED" || detail.status === "FAILED") {
          if (pollRef.current) clearInterval(pollRef.current);
        }
      } catch {
        if (!cancelled) setError("Could not load this analysis.");
        if (pollRef.current) clearInterval(pollRef.current);
      }
    }

    poll();
    pollRef.current = setInterval(poll, 900);
    return () => {
      cancelled = true;
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [params.id]);

  async function handleDownload() {
    setDownloading(true);
    try {
      const blob = await api.downloadReport(params.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pylens-report-${params.id}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  }

  const subScoreChartData = useMemo(() => {
    const subs = analysis?.sub_scores || {};
    return Object.entries(subs).map(([k, v]) => ({
      dimension: k.charAt(0).toUpperCase() + k.slice(1),
      score: v,
    }));
  }, [analysis]);

  if (error) {
    return (
      <AuthGuard>
        <div className="mx-auto max-w-2xl rounded-lg border border-red-200 bg-red-50 p-8 text-center">
          <p className="font-display text-lg font-semibold text-navy-900">Unable to load analysis</p>
          <p className="mt-2 text-sm text-red-700">{error}</p>
        </div>
      </AuthGuard>
    );
  }

  if (!analysis) {
    return (
      <AuthGuard>
        <div className="flex h-64 items-center justify-center text-sm text-navy-500">
          Loading PyLens AI analysis…
        </div>
      </AuthGuard>
    );
  }

  if (analysis.status === "QUEUED" || analysis.status === "RUNNING") {
    return (
      <AuthGuard>
        <div className="mx-auto flex max-w-2xl flex-col items-center justify-center rounded-lg border border-slate-200 bg-white py-20 text-center shadow-sm">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-slate-200 border-t-brand-600" />
          <p className="mt-5 font-display text-lg font-semibold text-navy-900">
            {analysis.status === "QUEUED"
              ? "Queued for PyLens AI analysis…"
              : "Analyzing Python code…"}
          </p>
          <p className="mt-1 text-sm text-navy-500">
            Computing AST metrics, code smells, security patterns, and ML defect risk.
          </p>
        </div>
      </AuthGuard>
    );
  }

  if (analysis.status === "FAILED") {
    return (
      <AuthGuard>
        <div className="mx-auto max-w-2xl rounded-lg border border-red-200 bg-red-50 p-8 text-center shadow-sm">
          <p className="font-display text-lg font-semibold text-navy-900">Analysis failed</p>
          <p className="mt-2 text-sm text-red-700">{analysis.error_message}</p>
          <Link
            href="/analyze"
            className="mt-5 inline-block rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            Back to Analyze Code
          </Link>
        </div>
      </AuthGuard>
    );
  }

  const metrics = analysis.metrics!;
  const findings = analysis.findings || [];
  const security = analysis.security_findings || [];
  const functionRisk = analysis.function_risk || [];
  const subScores = analysis.sub_scores || {};
  const recs = analysis.recommendations || [];
  const riskColor = RISK_COLORS[analysis.risk_level ?? "LOW"] || "#2563eb";

  return (
    <AuthGuard>
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-2xl font-semibold text-navy-900">
                {analysis.filename}
              </h1>
              {analysis.from_cache && (
                <span className="rounded-full border border-brand-100 bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700">
                  Cached
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-navy-500">
              Analyzed on {new Date(analysis.created_at).toLocaleString()}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={`/compare?before=${analysis.id}`}
              className="rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-navy-700 shadow-sm transition-colors hover:bg-slate-50"
            >
              Compare
            </Link>
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-700 disabled:opacity-60"
            >
              {downloading ? "Preparing PDF…" : "Download PDF report"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-around gap-4">
              <ScoreDial score={analysis.quality_score ?? 0} label="Quality score" />
              <div className="flex flex-col items-center gap-2">
                <span
                  className="rounded-md border px-4 py-2 font-display text-xl font-semibold"
                  style={{
                    color: riskColor,
                    borderColor: `${riskColor}44`,
                    backgroundColor: `${riskColor}12`,
                  }}
                >
                  {analysis.risk_level}
                </span>
                <span className="text-center font-mono text-xs uppercase tracking-wider text-navy-500">
                  Defect risk ({analysis.risk_score}/100)
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
            <h2 className="mb-4 text-sm font-semibold text-navy-900">Five quality sub-scores</h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="flex flex-col gap-3">
                {Object.entries(subScores).map(([k, v]) => (
                  <SubScoreBar
                    key={k}
                    label={k.charAt(0).toUpperCase() + k.slice(1)}
                    value={v as number}
                  />
                ))}
              </div>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={subScoreChartData} layout="vertical" margin={{ left: 16 }}>
                    <CartesianGrid stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} stroke="#64748b" fontSize={11} />
                    <YAxis type="category" dataKey="dimension" stroke="#334155" fontSize={11} width={92} />
                    <Tooltip
                      contentStyle={{
                        background: "#ffffff",
                        border: "1px solid #e2e8f0",
                        borderRadius: "8px",
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="score" fill="#4338ca" radius={[0, 4, 4, 0]} barSize={14} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>

        {analysis.ai_explanation && (
          <div className="mt-5 rounded-lg border border-brand-100 bg-brand-50 p-5 shadow-sm">
            <h2 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-brand-700">
              AI explanation
            </h2>
            <p className="text-sm leading-relaxed text-navy-800">{analysis.ai_explanation}</p>
          </div>
        )}

        <div className="mt-5 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-sm font-semibold text-navy-900">Code metrics</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              ["Lines of code", metrics.loc],
              ["Functions", metrics.function_count],
              ["Classes", metrics.class_count],
              ["Avg complexity", metrics.avg_complexity],
              ["Max complexity", metrics.max_complexity],
              ["Avg fn length", metrics.avg_function_length],
              ["Max fn length", metrics.max_function_length],
              ["Max nesting depth", metrics.max_nesting_depth],
            ].map(([label, value]) => (
              <div key={label as string} className="rounded-md border border-slate-100 bg-slate-50 p-3">
                <p className="text-xs text-navy-500">{label}</p>
                <p className="mt-1 font-mono text-lg font-semibold text-navy-900">
                  {String(value)}
                </p>
              </div>
            ))}
          </div>
        </div>

        {functionRisk.length > 0 && (
          <div className="mt-5 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-6 py-4">
              <h2 className="text-sm font-semibold text-navy-900">Function-level risk</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 text-left text-xs uppercase tracking-wide text-navy-500">
                    <th className="px-6 py-2.5 font-semibold">Function</th>
                    <th className="px-6 py-2.5 font-semibold">Complexity</th>
                    <th className="px-6 py-2.5 font-semibold">Length</th>
                    <th className="px-6 py-2.5 font-semibold">Risk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {functionRisk.map((f) => (
                    <tr key={f.name + f.line}>
                      <td className="px-6 py-3 font-mono font-medium text-navy-900">
                        {f.name}() <span className="text-xs font-normal text-navy-400">L{f.line}</span>
                      </td>
                      <td className="px-6 py-3 text-navy-700">{f.complexity}</td>
                      <td className="px-6 py-3 text-navy-700">{f.length}</td>
                      <td className="px-6 py-3">
                        <SeverityBadge severity={f.risk} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-sm font-semibold text-navy-900">
              Code smells ({findings.length})
            </h2>
            {findings.length === 0 ? (
              <p className="text-sm text-navy-500">No code smells detected.</p>
            ) : (
              <div className="flex flex-col divide-y divide-slate-200">
                {findings.map((f, i) => (
                  <div key={i} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-center gap-2">
                      <SeverityBadge severity={f.severity} />
                      <span className="text-sm font-semibold text-navy-900">{f.title}</span>
                      {f.line && (
                        <span className="font-mono text-xs text-navy-500">Line {f.line}</span>
                      )}
                    </div>
                    <p className="mt-1.5 text-sm text-navy-700">{f.description}</p>
                    <p className="mt-1 text-xs text-navy-500">{f.recommendation}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-1 text-sm font-semibold text-navy-900">
              Security findings ({security.length})
            </h2>
            <p className="mb-4 text-xs text-navy-500">
              Static security pattern scanning — does not replace a full security audit.
            </p>
            {security.length === 0 ? (
              <p className="text-sm text-navy-500">No high-confidence security patterns detected.</p>
            ) : (
              <div className="flex flex-col divide-y divide-slate-200">
                {security.map((f, i) => (
                  <div key={i} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-center gap-2">
                      <SeverityBadge severity={f.severity} />
                      <span className="text-sm font-semibold text-navy-900">{f.issue}</span>
                      {f.line && (
                        <span className="font-mono text-xs text-navy-500">Line {f.line}</span>
                      )}
                    </div>
                    <p className="mt-1.5 text-sm text-navy-700">{f.explanation}</p>
                    <p className="mt-1 text-xs text-navy-500">{f.recommendation}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {recs.length > 0 && (
          <div className="mt-5 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-sm font-semibold text-navy-900">
              Prioritized recommendations
            </h2>
            <ol className="flex flex-col gap-3">
              {recs.map((r) => (
                <li
                  key={r.rank}
                  className="rounded-md border border-slate-100 bg-slate-50 p-3.5 text-sm"
                >
                  <span className="font-mono text-xs font-semibold uppercase tracking-wide text-brand-600">
                    #{r.rank} · {r.priority_label}
                  </span>
                  <p className="mt-1 text-navy-800">{r.recommendation}</p>
                </li>
              ))}
            </ol>
          </div>
        )}

        {analysis.source_code && (
          <div className="mt-5 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-6 py-4">
              <h2 className="text-sm font-semibold text-navy-900">Analyzed source code</h2>
            </div>
            <pre className="scrollbar-thin max-h-[460px] overflow-auto bg-slate-50 p-6 font-mono text-xs leading-relaxed text-navy-800">
              {analysis.source_code.split("\n").map((line, i) => (
                <div key={i} className="flex gap-4">
                  <span className="w-8 shrink-0 select-none text-right text-navy-400">{i + 1}</span>
                  <span>{line}</span>
                </div>
              ))}
            </pre>
          </div>
        )}
      </div>
    </AuthGuard>
  );
}
