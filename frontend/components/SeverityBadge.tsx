const SEVERITY_STYLES: Record<string, string> = {
  LOW: "border-blue-200 bg-blue-50 text-blue-700",
  MEDIUM: "border-amber-200 bg-amber-50 text-amber-700",
  HIGH: "border-red-200 bg-red-50 text-red-700",
  CRITICAL: "border-rose-300 bg-rose-100 text-rose-900",
};

export default function SeverityBadge({ severity }: { severity: string }) {
  const style = SEVERITY_STYLES[severity] || SEVERITY_STYLES.LOW;
  return (
    <span
      className={`inline-flex items-center rounded-sm border px-2 py-0.5 font-mono text-[11px] font-medium tracking-wide ${style}`}
    >
      {severity}
    </span>
  );
}
