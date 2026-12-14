"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { clearToken } from "@/lib/api";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview" },
  { href: "/analyze", label: "Analyze Code" },
  { href: "/compare", label: "Compare Results" },
  { href: "/history", label: "Analysis History" },
  { href: "/reports", label: "Reports" },
  { href: "/settings", label: "Settings" },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();

  return (
    <aside className="flex w-full flex-col justify-between border-b border-slate-200 bg-white px-4 py-4 md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:border-b-0 md:border-r md:px-5 md:py-6">
      <div>
        <Link href="/dashboard" className="mb-4 flex items-center gap-2.5 px-2 md:mb-8">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-xs font-bold text-white shadow-sm">
            Py
          </span>
          <div>
            <span className="block font-display text-[15px] font-semibold leading-tight text-navy-900">
              PyLens AI
            </span>
            <span className="block text-[11px] text-navy-500">Code Quality &amp; Risk</span>
          </div>
        </Link>

        <nav className="flex flex-wrap gap-1 md:flex-col">
          {NAV_ITEMS.map((item) => {
            const active = pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-brand-50 text-brand-600"
                    : "text-navy-700 hover:bg-slate-100 hover:text-navy-900"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-4 border-t border-slate-200 pt-4 md:mt-0">
        <button
          onClick={() => {
            clearToken();
            router.push("/login");
          }}
          className="w-full rounded-md px-3 py-2 text-left text-sm font-medium text-navy-500 transition-colors hover:bg-slate-100 hover:text-navy-900"
        >
          Sign out
        </button>
      </div>
    </aside>
  );
}
