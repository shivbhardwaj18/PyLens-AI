export default function ScoreDial({ score, label, size = 136 }: { score: number; label: string; size?: number }) {
  const radius = (size - 14) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const offset = circumference - (clamped / 100) * circumference;

  const color =
    clamped >= 80 ? "#2563eb" : clamped >= 60 ? "#4f46e5" : clamped >= 40 ? "#d97706" : "#dc2626";

  return (
    <div className="flex flex-col items-center gap-2">
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} stroke="#e2e8f0" strokeWidth={10} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={10}
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 0.6s ease" }}
        />
        <text
          x="50%"
          y="50%"
          textAnchor="middle"
          dominantBaseline="middle"
          transform={`rotate(90 ${size / 2} ${size / 2})`}
          className="fill-navy-900 font-display text-[28px] font-semibold"
        >
          {Math.round(clamped)}
        </text>
      </svg>
      <span className="font-mono text-xs uppercase tracking-wider text-navy-500">{label}</span>
    </div>
  );
}
