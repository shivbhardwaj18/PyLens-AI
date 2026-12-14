"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import AuthGuard from "@/components/AuthGuard";
import SeverityBadge from "@/components/SeverityBadge";
import { AnalysisSummary, api } from "@/lib/api";

const RISK_COLORS: Record<string, string> = {
  LOW: "#2563eb",
  MEDIUM: "#d97706",
  HIGH: "#dc2626",
  CRITICAL: "#991b1b",
};

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-navy-500">{label}</p>
      <p className="mt-2 font-display text-3xl font-semibold text-navy-900">{value}</p>
      {sub && <p className="mt-1 text-xs text-navy-500">{sub}</p>}
    </div>
  );
}

export default function DashboardPage() {
  const [analyses, setAnalyses] = useState<AnalysisSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .listAnalyses()
      .then((data) => {
        setAnalyses(data);
        setLoading(false);
      })
      .catch(() => {
        setError("Unable to load dashboard analyses.");
        setLoading(false);
      });
  }, []);

  const completed = useMemo(() => analyses.filter((a) => a.status === "COMPLETED"), [analyses]);

  const avgQuality = useMemo(() => {
    if (completed.length === 0) return null;
    const total = completed.reduce((sum, a) => sum + (a.quality_score ?? 0), 0);
    return Math.round((total / completed.length) * 10) / 10;
  }, [completed]);

  const highRiskCount = useMemo(
    () => completed.filter((a) => a.risk_level === "HIGH" || a.risk_level === "CRITICAL").length,
    [completed]
  );

  const totalFindings = useMemo(
    () =>
      completed.reduce(
        (sum, a) => sum + (a.smell_count ?? 0) + (a.security_count ?? 0),
        0
      ),
    [completed]
  );

  const trendData = useMemo(
    () =>
      [...completed]
        .reverse()
        .slice(-12)
        .map((a, i) => ({
          name: `#${i + 1}`,
          file: a.filename,
          score: a.quality_score ?? 0,
        })),
    [completed]
  );

  const riskDistribution = useMemo(() => {
    const counts: Record<string, number> = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
    completed.forEach((a) => {
      if (a.risk_level) counts[a.risk_level] = (counts[a.risk_level] || 0) + 1;
    });
    return Object.entries(counts)
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({ name, value }));
  }, [completed]);

  return (
    <AuthGuard>
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-navy-900">Overview</h1>
            <p className="mt-1 text-sm text-navy-500">
              Real-time Python code quality, risk trends, and recent PyLens AI activity.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {completed.length >= 2 && (
              <Link
                href="/compare"
                className="rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-navy-700 shadow-sm transition-colors hover:bg-slate-50"
              >
                Compare results
              </Link>
            )}
            <Link
              href="/analyze"
              className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-700"
            >
              Analyze code
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="rounded-lg border border-slate-200 bg-white p-12 text-center text-sm text-navy-500 shadow-sm">
            Loading PyLens AI overview…
          </div>
        ) : error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-700">
            {error}
          </div>
        ) : analyses.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-12 text-center shadow-sm">
            <h2 className="font-display text-lg font-semibold text-navy-900">
              No PyLens AI analyses yet
            </h2>
            <p className="mt-1.5 text-sm text-navy-500">
              Paste Python code or upload a .py file to compute your first quality score and defect risk report.
            </p>
            <Link
              href="/analyze"
              className="mt-5 inline-block rounded-md bg-brand-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
            >
              Run your first analysis
            </Link>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Total analyses"
                value={String(analyses.length)}
                sub={`${completed.length} completed`}
              />
              <StatCard
                label="Average quality score"
                value={avgQuality !== null ? `${avgQuality}/100` : "—"}
                sub="Across completed runs"
              />
              <StatCard
                label="High-risk analyses"
                value={String(highRiskCount)}
                sub="HIGH or CRITICAL risk"
              />
              <StatCard
                label="Detected findings"
                value={completed.length ? String(totalFindings) : "—"}
                sub="Smells + security patterns"
              />
            </div>

            <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-navy-900">Quality score trend</h2>
                  <span className="text-xs text-navy-500">Last {trendData.length} completed</span>
                </div>
                {trendData.length > 1 ? (
                  <ResponsiveContainer width="100%" height={230}>
                    <LineChart data={trendData}>
                      <CartesianGrid stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="name" stroke="#64748b" fontSize={12} />
                      <YAxis stroke="#64748b" fontSize={12} domain={[0, 100]} />
                      <Tooltip
                        contentStyle={{
                          background: "#ffffff",
                          border: "1px solid #e2e8f0",
                          borderRadius: "8px",
                          fontSize: 12,
                          color: "#0f172a",
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="score"
                        stroke="#4338ca"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: "#4338ca" }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="py-16 text-center text-sm text-navy-500">
                    Complete at least two analyses to visualize your quality score trend.
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="mb-4 text-sm font-semibold text-navy-900">Risk distribution</h2>
                {riskDistribution.length > 0 ? (
                  <>
                    <ResponsiveContainer width="100%" height={190}>
                      <PieChart>
                        <Pie
                          data={riskDistribution}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={45}
                          outerRadius={74}
                          paddingAngle={2}
                        >
                          {riskDistribution.map((entry) => (
                            <Cell key={entry.name} fill={RISK_COLORS[entry.name] || "#4338ca"} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            background: "#ffffff",
                            border: "1px solid #e2e8f0",
                            borderRadius: "8px",
                            fontSize: 12,
                            color: "#0f172a",
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="mt-2 flex flex-wrap justify-center gap-3 text-xs text-navy-700">
                      {riskDistribution.map((item) => (
                        <span key={item.name} className="inline-flex items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: RISK_COLORS[item.name] }}
                          />
                          {item.name}: {item.value}
                        </span>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="py-16 text-center text-sm text-navy-500">
                    No completed analyses yet.
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                  <h2 className="text-sm font-semibold text-navy-900">Recent analysis history</h2>
                  <Link href="/history" className="text-xs font-medium text-brand-600 hover:text-brand-700">
                    View all
                  </Link>
                </div>
                <div className="divide-y divide-slate-200">
                  {analyses.slice(0, 6).map((a) => (
                    <Link
                      key={a.id}
                      href={`/analysis/${a.id}`}
                      className="flex items-center justify-between px-6 py-3.5 text-sm transition-colors hover:bg-slate-50"
                    >
                      <div>
                        <span className="block font-mono font-medium text-navy-900">{a.filename}</span>
                        <span className="text-xs text-navy-500">
                          {new Date(a.created_at).toLocaleString()}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs font-medium text-navy-700">
                          {a.quality_score !== null ? `${a.quality_score}/100` : a.status}
                        </span>
                        {a.risk_level && <SeverityBadge severity={a.risk_level} />}
                      </div>
                    </Link>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-200 px-6 py-4">
                  <h2 className="text-sm font-semibold text-navy-900">Recent activity</h2>
                </div>
                <div className="divide-y divide-slate-200">
                  {analyses.slice(0, 6).map((a) => (
                    <div key={a.id} className="flex items-start justify-between gap-3 px-6 py-3.5 text-sm">
                      <div>
                        <p className="text-navy-800">
                          <span className="font-mono font-medium">{a.filename}</span>{" "}
                          {a.status === "COMPLETED"
                            ? a.from_cache
                              ? "served from SHA-256 cache"
                              : "completed static & risk analysis"
                            : `is ${a.status.toLowerCase()}`}
                        </p>
                        <p className="mt-0.5 text-xs text-navy-500">
                          {a.status === "COMPLETED"
                            ? `${a.smell_count ?? 0} smells · ${a.security_count ?? 0} security findings`
                            : new Date(a.created_at).toLocaleString()}
                        </p>
                      </div>
                      <Link
                        href={`/analysis/${a.id}`}
                        className="shrink-0 text-xs font-medium text-brand-600 hover:text-brand-700"
                      >
                        Inspect
                      </Link>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AuthGuard>
  );
}
