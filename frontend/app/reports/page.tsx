"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import SeverityBadge from "@/components/SeverityBadge";
import { AnalysisSummary, api } from "@/lib/api";

export default function ReportsPage() {
  const [analyses, setAnalyses] = useState<AnalysisSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    api
      .listAnalyses()
      .then((data) => {
        setAnalyses(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const completed = useMemo(
    () => analyses.filter((a) => a.status === "COMPLETED"),
    [analyses]
  );

  async function handleDownload(id: string) {
    setDownloadingId(id);
    try {
      const blob = await api.downloadReport(id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pylens-report-${id}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <AuthGuard>
      <div className="mx-auto max-w-6xl">
        <div className="mb-6">
          <h1 className="font-display text-2xl font-semibold text-navy-900">Reports</h1>
          <p className="mt-1 text-sm text-navy-500">
            Download branded PyLens AI PDF quality and defect-risk reports for completed analyses.
          </p>
        </div>

        {loading ? (
          <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-sm text-navy-500 shadow-sm">
            Loading available reports…
          </div>
        ) : completed.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-12 text-center shadow-sm">
            <p className="font-medium text-navy-900">No completed PDF reports available yet.</p>
            <p className="mt-1 text-sm text-navy-500">
              Complete an analysis to generate and download a PyLens AI PDF report.
            </p>
            <Link
              href="/analyze"
              className="mt-4 inline-block rounded-md bg-brand-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
            >
              Analyze Python code
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {completed.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <span className="truncate font-mono text-sm font-semibold text-navy-900">
                      {a.filename}
                    </span>
                    {a.risk_level && <SeverityBadge severity={a.risk_level} />}
                  </div>
                  <p className="mt-1 text-xs text-navy-500">
                    Score: <span className="font-mono font-medium">{a.quality_score}/100</span> ·{" "}
                    {new Date(a.created_at).toLocaleString()}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    href={`/analysis/${a.id}`}
                    className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-navy-700 hover:bg-slate-50"
                  >
                    Open
                  </Link>
                  <button
                    onClick={() => handleDownload(a.id)}
                    disabled={downloadingId === a.id}
                    className="rounded-md bg-brand-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-brand-700 disabled:opacity-60"
                  >
                    {downloadingId === a.id ? "Generating…" : "Download PDF"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AuthGuard>
  );
}
