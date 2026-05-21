interface Props {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "default" | "warn" | "danger" | "ok";
}

const toneClass: Record<NonNullable<Props["tone"]>, string> = {
  default: "text-white",
  warn: "text-accent-warm",
  danger: "text-accent-danger",
  ok: "text-accent-ok"
};

export function StatCard({ label, value, hint, tone = "default" }: Props) {
  return (
    <div className="card p-4 flex flex-col gap-1">
      <span className="text-xs uppercase tracking-wider text-slate-400">{label}</span>
      <span className={`text-3xl font-semibold tabular-nums ${toneClass[tone]}`}>
        {value}
      </span>
      {hint && <span className="text-xs text-slate-400">{hint}</span>}
    </div>
  );
}
