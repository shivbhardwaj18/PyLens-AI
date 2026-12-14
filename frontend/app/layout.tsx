import type { Metadata } from "next";
import "./globals.css";

// NOTE: System font stacks keep Next.js builds deterministic even in
// offline/network-restricted environments where Google Fonts cannot be fetched.
export const metadata: Metadata = {
  title: "PyLens AI – Intelligent Python Code Quality & Risk Analyzer",
  description:
    "Analyze Python code quality, complexity, code smells, security patterns, and predicted defect risk with explainable AI insights.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-canvas font-body text-navy-900 antialiased">{children}</body>
    </html>
  );
}
