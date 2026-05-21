import Link from "next/link";
import type { RiskScore, Shipment } from "@/lib/types";
import { RiskChip } from "./RiskChip";

interface Props {
  shipment: Shipment & {
    sensor_count: number;
    latest_temp_c: number | null;
    latest_recorded_at: string | null;
    risk: RiskScore;
  };
}

const profileLabel: Record<Shipment["cargo_profile"], string> = {
  frozen: "Frozen",
  chilled: "Chilled",
  ambient: "Ambient",
  pharma: "Pharma"
};

export function ShipmentCard({ shipment: s }: Props) {
  const inBand =
    s.latest_temp_c !== null &&
    s.latest_temp_c >= s.min_temp_c &&
    s.latest_temp_c <= s.max_temp_c;

  return (
    <Link
      href={`/shipments/${s.id}`}
      className="card p-4 hover:border-accent/40 transition-colors group block"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs text-slate-400 font-mono">{s.id}</div>
          <div className="text-base font-semibold truncate">{s.reference}</div>
          <div className="text-xs text-slate-400 mt-0.5 truncate">{s.carrier}</div>
        </div>
        <RiskChip risk={s.risk} />
      </div>

      <div className="mt-3 text-sm flex items-center gap-2">
        <span className="text-slate-400 truncate">{s.origin}</span>
        <span className="text-slate-400/60">→</span>
        <span className="truncate">{s.destination}</span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
        <div>
          <div className="text-slate-400 uppercase tracking-wider">Cargo</div>
          <div className="text-white">{profileLabel[s.cargo_profile]}</div>
        </div>
        <div>
          <div className="text-slate-400 uppercase tracking-wider">Range</div>
          <div className="font-mono">
            {s.min_temp_c}° / {s.max_temp_c}°
          </div>
        </div>
        <div>
          <div className="text-slate-400 uppercase tracking-wider">Now</div>
          <div
            className={`font-mono ${
              s.latest_temp_c === null
                ? "text-slate-400"
                : inBand
                  ? "text-accent-ok"
                  : "text-accent-danger"
            }`}
          >
            {s.latest_temp_c === null ? "—" : `${s.latest_temp_c.toFixed(1)}°`}
          </div>
        </div>
      </div>

      <div className="mt-3 flex justify-between items-center text-xs text-slate-400">
        <span>{s.sensor_count} sensors</span>
        <span className="group-hover:text-accent transition-colors">
          View details →
        </span>
      </div>
    </Link>
  );
}
