"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import SeverityBadge from "@/components/SeverityBadge";
import { AnalysisSummary, api } from "@/lib/api";

export default function HistoryPage() {
  const [analyses, setAnalyses] = useState<AnalysisSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .listAnalyses()
      .then((data) => {
        setAnalyses(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <AuthGuard>
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-navy-900">Analysis History</h1>
            <p className="mt-1 text-sm text-navy-500">
              Every PyLens AI scan you have run, ordered from most recent.
            </p>
          </div>
          <Link
            href="/analyze"
            className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
          >
            New analysis
          </Link>
        </div>

        {loading && (
          <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-sm text-navy-500 shadow-sm">
            Loading analysis history…
          </div>
        )}

        {!loading && analyses.length === 0 && (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-12 text-center shadow-sm">
            <p className="font-medium text-navy-900">No analyses recorded yet.</p>
            <p className="mt-1 text-sm text-navy-500">
              Analyze a Python snippet or file to build your quality history.
            </p>
            <Link
              href="/analyze"
              className="mt-4 inline-block rounded-md bg-brand-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
            >
              Run your first analysis
            </Link>
          </div>
        )}

        {analyses.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-navy-500">
                  <th className="px-6 py-3 font-semibold">File</th>
                  <th className="px-6 py-3 font-semibold">Date &amp; Time</th>
                  <th className="px-6 py-3 font-semibold">Quality Score</th>
                  <th className="px-6 py-3 font-semibold">Risk Category</th>
                  <th className="px-6 py-3 font-semibold">Status</th>
                  <th className="px-6 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {analyses.map((a) => (
                  <tr key={a.id} className="transition-colors hover:bg-slate-50">
                    <td className="px-6 py-3.5 font-mono font-medium text-navy-900">
                      {a.filename}
                    </td>
                    <td className="px-6 py-3.5 text-navy-500">
                      {new Date(a.created_at).toLocaleString()}
                    </td>
                    <td className="px-6 py-3.5 font-mono font-medium text-navy-800">
                      {a.quality_score !== null ? `${a.quality_score}/100` : "—"}
                    </td>
                    <td className="px-6 py-3.5">
                      {a.risk_level ? <SeverityBadge severity={a.risk_level} /> : "—"}
                    </td>
                    <td className="px-6 py-3.5 text-xs font-medium text-navy-600">{a.status}</td>
                    <td className="px-6 py-3.5 text-right">
                      <div className="inline-flex items-center gap-3">
                        <Link
                          href={`/analysis/${a.id}`}
                          className="text-xs font-semibold text-brand-600 hover:text-brand-700"
                        >
                          View report
                        </Link>
                        {a.status === "COMPLETED" && (
                          <Link
                            href={`/compare?before=${a.id}`}
                            className="text-xs font-medium text-navy-600 hover:text-navy-900"
                          >
                            Compare
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AuthGuard>
  );
}
