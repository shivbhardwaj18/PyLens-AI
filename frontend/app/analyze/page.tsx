"use client";

import { ChangeEvent, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AuthGuard from "@/components/AuthGuard";
import { api, ApiError } from "@/lib/api";

const MAX_UPLOAD_SIZE_BYTES = 256 * 1024; // 256 KB

const SAMPLE_RISKY = `import hashlib

password = "SuperSecret123"


def process_payment(user, amount, currency, method, discount, tax_rate, notes, retries, meta, flag):
    result = None
    if user is not None:
        if amount > 0:
            if currency == "USD":
                if method == "card":
                    if discount is not None:
                        total = amount - discount
                        result = "ok"
                    else:
                        result = "missing_discount"
                else:
                    result = "unsupported_method"
            else:
                result = "unsupported_currency"
        else:
            result = "invalid_amount"
    else:
        result = "no_user"
    return result


def hash_password(pw):
    return hashlib.md5(pw.encode()).hexdigest()


def run_query(user_input):
    query = "SELECT * FROM users WHERE name = '" + user_input + "'"
    return query
`;

const SAMPLE_GOOD = `from dataclasses import dataclass


@dataclass
class Order:
    amount: float
    tax_rate: float
    discount: float = 0.0


def calculate_total(order: Order) -> float:
    """Return the final total for an order after discount and tax."""
    discounted = order.amount - order.discount
    return round(discounted * (1 + order.tax_rate), 2)
`;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export default function AnalyzePage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [filename, setFilename] = useState("pasted_code.py");
  const [code, setCode] = useState("");
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const byteSize = useMemo(() => {
    if (uploadedFile) return uploadedFile.size;
    return new Blob([code]).size;
  }, [code, uploadedFile]);

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".py")) {
      setError("Invalid file type. Please upload a Python (.py) file.");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      setError(
        `File is too large (${formatBytes(file.size)}). Maximum allowed size is ${formatBytes(MAX_UPLOAD_SIZE_BYTES)}.`
      );
      e.target.value = "";
      return;
    }

    try {
      const content = await file.text();
      if (!content.trim()) {
        setError("The selected .py file is empty.");
        e.target.value = "";
        return;
      }
      setFilename(file.name);
      setCode(content);
      setUploadedFile(file);
    } catch {
      setError("Could not read the selected file as UTF-8 text.");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!code.trim()) {
      setError("Please paste Python code or upload a .py file first.");
      return;
    }

    setLoading(true);
    try {
      const result = uploadedFile
        ? await api.uploadPythonFile(uploadedFile)
        : await api.createAnalysis(code, filename || "pasted_code.py");
      router.push(`/analysis/${result.id}`);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Analysis could not be started. Please try again."
      );
      setLoading(false);
    }
  }

  return (
    <AuthGuard>
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-navy-900">Analyze Code</h1>
            <p className="mt-1 text-sm text-navy-500">
              Paste Python source code or upload a <span className="font-mono">.py</span> file.
              PyLens AI performs static analysis only and never executes uploaded code.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setUploadedFile(null);
                setCode(SAMPLE_RISKY);
                setFilename("sample_risky.py");
                setError(null);
              }}
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-navy-700 shadow-sm transition-colors hover:bg-slate-50"
            >
              Load risky sample
            </button>
            <button
              type="button"
              onClick={() => {
                setUploadedFile(null);
                setCode(SAMPLE_GOOD);
                setFilename("sample_good.py");
                setError(null);
              }}
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-navy-700 shadow-sm transition-colors hover:bg-slate-50"
            >
              Load clean sample
            </button>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-500">
                  File name
                </label>
                <input
                  value={filename}
                  onChange={(e) => {
                    setFilename(e.target.value);
                    setUploadedFile(null);
                  }}
                  className="w-60 rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-navy-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  placeholder="script.py"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-500">
                  Upload .py file
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".py"
                  onChange={handleFileSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-navy-700 transition-colors hover:bg-slate-100"
                >
                  Choose .py file (max 256 KB)
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-navy-700">
              <span className="font-mono font-medium">{filename || "pasted_code.py"}</span>
              <span className="text-navy-400">·</span>
              <span>{formatBytes(byteSize)}</span>
            </div>
          </div>

          <textarea
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setUploadedFile(null);
            }}
            spellCheck={false}
            placeholder="# Paste your Python source code here or upload a .py file above"
            className="scrollbar-thin h-96 w-full resize-y rounded-lg border border-slate-300 bg-slate-50 p-4 font-mono text-sm leading-relaxed text-navy-900 outline-none transition-colors focus:border-brand-600 focus:bg-white focus:ring-2 focus:ring-brand-100"
          />

          {error && (
            <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-navy-500">
              Python (.py) static analysis · AST + Radon + scikit-learn + AI review
            </span>
            <button
              type="submit"
              disabled={loading}
              className="rounded-md bg-brand-600 px-6 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-700 disabled:opacity-60"
            >
              {loading ? "Starting PyLens AI analysis…" : "Analyze code"}
            </button>
          </div>
        </form>
      </div>
    </AuthGuard>
  );
}
