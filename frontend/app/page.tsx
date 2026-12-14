import Link from "next/link";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-canvas text-navy-900">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-xs font-bold text-white shadow-sm">
            Py
          </span>
          <span className="font-display text-[17px] font-semibold text-navy-900">PyLens AI</span>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <Link
            href="/login"
            className="rounded-md px-3.5 py-2 font-medium text-navy-700 transition-colors hover:bg-slate-100 hover:text-navy-900"
          >
            Log in
          </Link>
          <Link
            href="/register"
            className="rounded-md bg-brand-600 px-4 py-2 font-medium text-white shadow-sm transition-colors hover:bg-brand-700"
          >
            Get started
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-3xl px-6 pt-16 text-center sm:pt-24">
        <span className="inline-flex items-center rounded-full border border-brand-100 bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
          Intelligent Python Code Quality &amp; Risk Analyzer
        </span>
        <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight text-navy-900 sm:text-5xl sm:leading-[1.12]">
          Clear visibility into Python code quality and defect risk.
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-navy-500 sm:text-lg">
          PyLens AI combines static AST metrics, code smell detection, security pattern scanning,
          ML-based defect risk estimation, and validated AI explanations in one clean workspace.
        </p>
        <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
          <Link
            href="/register"
            className="rounded-md bg-brand-600 px-6 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-700"
          >
            Start analyzing Python code
          </Link>
          <Link
            href="/login"
            className="rounded-md border border-slate-200 bg-white px-6 py-3 text-sm font-medium text-navy-700 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            Sign in to workspace
          </Link>
        </div>
      </section>

      <section className="mx-auto mt-20 grid max-w-5xl grid-cols-1 gap-5 px-6 pb-24 sm:grid-cols-3">
        {[
          {
            title: "Deterministic Quality & Smells",
            body: "Measure maintainability, complexity, readability, structure, and security across 5 sub-scores using static AST analysis.",
          },
          {
            title: "Explainable ML Defect Risk",
            body: "Estimate LOW to CRITICAL defect risk with a scikit-learn model and compare improvements across revisions.",
          },
          {
            title: "Validated AI & PDF Reports",
            body: "Get schema-validated AI summaries with automatic fallback, usage tracking, and publication-ready PDF reports.",
          },
        ].map((item) => (
          <div
            key={item.title}
            className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h3 className="font-display text-base font-semibold text-navy-900">{item.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-navy-500">{item.body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
