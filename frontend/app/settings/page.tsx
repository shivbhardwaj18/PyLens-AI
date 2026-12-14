"use client";

import { useEffect, useState } from "react";
import AuthGuard from "@/components/AuthGuard";
import { api, LLMUsageSummary } from "@/lib/api";

export default function SettingsPage() {
  const [usage, setUsage] = useState<LLMUsageSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getLLMUsage()
      .then((data) => {
        setUsage(data);
        setLoading(false);
      })
      .catch(() => {
        setError("Could not load AI usage telemetry.");
        setLoading(false);
      });
  }, []);

  return (
    <AuthGuard>
      <div className="mx-auto max-w-6xl">
        <div className="mb-6">
          <h1 className="font-display text-2xl font-semibold text-navy-900">Settings &amp; AI Usage</h1>
          <p className="mt-1 text-sm text-navy-500">
            Environment-backed LLM configuration status and persistent token/cost audit logs.
          </p>
        </div>

        {loading ? (
          <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-sm text-navy-500 shadow-sm">
            Loading PyLens AI settings and usage logs…
          </div>
        ) : error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-700">
            {error}
          </div>
        ) : (
          usage && (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="text-sm font-semibold text-navy-900">LLM Explanation Runtime</h2>
                  <p className="mt-1 text-xs text-navy-500">
                    Configured via backend environment variables (secrets never exposed to client).
                  </p>
                  <dl className="mt-4 space-y-2.5 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-navy-500">Provider</dt>
                      <dd className="font-mono font-medium text-navy-900">{usage.provider}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-navy-500">Model</dt>
                      <dd className="font-mono font-medium text-navy-900">{usage.model_name}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-navy-500">API key status</dt>
                      <dd className="font-medium text-navy-900">
                        {usage.api_key_configured
                          ? "Configured (live LLM + fallback)"
                          : "Unset (deterministic fallback active)"}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-navy-500">Token pricing env vars</dt>
                      <dd className="font-medium text-navy-900">
                        {usage.pricing_configured ? "Configured" : "Unavailable"}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="text-sm font-semibold text-navy-900">Your AI Usage Summary</h2>
                  <p className="mt-1 text-xs text-navy-500">
                    Aggregated strictly from persisted provider responses in SQLite/PostgreSQL.
                  </p>
                  <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-md border border-slate-100 bg-slate-50 p-3">
                      <dt className="text-xs text-navy-500">Total Requests</dt>
                      <dd className="mt-1 font-mono text-lg font-semibold text-navy-900">
                        {usage.total_requests}
                      </dd>
                    </div>
                    <div className="rounded-md border border-slate-100 bg-slate-50 p-3">
                      <dt className="text-xs text-navy-500">Total Tokens</dt>
                      <dd className="mt-1 font-mono text-lg font-semibold text-navy-900">
                        {usage.total_tokens !== null ? usage.total_tokens : "Unavailable"}
                      </dd>
                    </div>
                    <div className="rounded-md border border-slate-100 bg-slate-50 p-3">
                      <dt className="text-xs text-navy-500">Fallback / Failed</dt>
                      <dd className="mt-1 font-mono text-lg font-semibold text-navy-900">
                        {usage.fallback_requests} / {usage.failed_requests}
                      </dd>
                    </div>
                    <div className="rounded-md border border-slate-100 bg-slate-50 p-3">
                      <dt className="text-xs text-navy-500">Estimated Cost (USD)</dt>
                      <dd className="mt-1 font-mono text-lg font-semibold text-navy-900">
                        {usage.total_estimated_cost_usd !== null
                          ? `$${usage.total_estimated_cost_usd.toFixed(6)}`
                          : "Unavailable"}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              <div className="mt-6 overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-200 px-6 py-4">
                  <h2 className="text-sm font-semibold text-navy-900">Recent AI Usage Logs</h2>
                </div>
                {usage.logs.length === 0 ? (
                  <p className="p-6 text-sm text-navy-500">
                    No AI explanation requests logged for your account yet.
                  </p>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 text-left text-xs uppercase tracking-wide text-navy-500">
                        <th className="px-6 py-3 font-semibold">Timestamp</th>
                        <th className="px-6 py-3 font-semibold">Provider / Model</th>
                        <th className="px-6 py-3 font-semibold">Tokens (In / Out / Total)</th>
                        <th className="px-6 py-3 font-semibold">Latency</th>
                        <th className="px-6 py-3 font-semibold">Est. Cost</th>
                        <th className="px-6 py-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {usage.logs.map((log) => (
                        <tr key={log.id}>
                          <td className="px-6 py-3 text-xs text-navy-500">
                            {new Date(log.created_at).toLocaleString()}
                          </td>
                          <td className="px-6 py-3 font-mono text-xs text-navy-900">
                            {log.provider} / {log.model_name}
                          </td>
                          <td className="px-6 py-3 font-mono text-xs text-navy-700">
                            {log.token_usage_available
                              ? `${log.input_tokens ?? "—"} / ${log.output_tokens ?? "—"} / ${log.total_tokens ?? "—"}`
                              : "Unavailable"}
                          </td>
                          <td className="px-6 py-3 font-mono text-xs text-navy-700">
                            {log.response_time_ms !== null ? `${log.response_time_ms} ms` : "—"}
                          </td>
                          <td className="px-6 py-3 font-mono text-xs text-navy-700">
                            {log.estimated_cost_usd !== null
                              ? `$${log.estimated_cost_usd.toFixed(6)}`
                              : "Unavailable"}
                          </td>
                          <td className="px-6 py-3 font-mono text-xs text-navy-700">
                            {log.request_status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )
        )}
      </div>
    </AuthGuard>
  );
}
