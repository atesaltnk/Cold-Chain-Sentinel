import type { RiskScore } from "@/lib/types";

const map: Record<RiskScore["band"], { label: string; cls: string }> = {
  ok: { label: "OK", cls: "border-accent-ok/40 text-accent-ok bg-accent-ok/10" },
  watch: {
    label: "Watch",
    cls: "border-accent-warm/40 text-accent-warm bg-accent-warm/10"
  },
  at_risk: {
    label: "At Risk",
    cls: "border-accent-warm/60 text-accent-warm bg-accent-warm/15"
  },
  critical: {
    label: "Critical",
    cls: "border-accent-danger/50 text-accent-danger bg-accent-danger/10"
  }
};

export function RiskChip({ risk }: { risk: RiskScore }) {
  const m = map[risk.band];
  return (
    <span className={`chip ${m.cls}`} title={risk.factors.join(" · ") || "Healthy"}>
      <span
        className="pulse-dot"
        style={{ background: "currentColor", color: "currentColor" }}
      />
      {m.label} · {risk.score}
    </span>
  );
}
