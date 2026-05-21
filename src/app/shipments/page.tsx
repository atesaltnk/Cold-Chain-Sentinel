"use client";

import { useEffect, useState } from "react";
import { ShipmentCard } from "@/components/ShipmentCard";
import type { RiskScore, Shipment } from "@/lib/types";

interface Row extends Shipment {
  sensor_count: number;
  latest_temp_c: number | null;
  latest_recorded_at: string | null;
  risk: RiskScore;
}

export default function ShipmentsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [filter, setFilter] = useState<"all" | "watch" | "critical">("all");

  useEffect(() => {
    const load = () =>
      fetch("/api/shipments")
        .then((r) => r.json())
        .then((d) => setRows(d.shipments ?? []));
    load();
    const id = setInterval(load, 8000);
    return () => clearInterval(id);
  }, []);

  const shown = rows.filter((r) =>
    filter === "all"
      ? true
      : filter === "critical"
        ? r.risk.band === "critical"
        : r.risk.band !== "ok"
  );

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Shipments</h1>
          <p className="text-sm text-slate-400 mt-1">
            {rows.length} total · sorted by status and recency
          </p>
        </div>
        <div className="flex gap-1 text-sm">
          {(["all", "watch", "critical"] as const).map((k) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`px-3 py-1.5 rounded-md border transition-colors capitalize ${
                filter === k
                  ? "bg-accent/15 text-accent border-accent/30"
                  : "bg-ink-800 border-ink-700 text-slate-400 hover:text-white"
              }`}
            >
              {k}
            </button>
          ))}
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {shown.map((s) => (
          <ShipmentCard key={s.id} shipment={s} />
        ))}
        {shown.length === 0 && (
          <div className="card p-6 text-slate-400 text-sm">No matching shipments.</div>
        )}
      </div>
    </div>
  );
}
