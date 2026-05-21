"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { TempChart } from "@/components/TempChart";
import { AlertItem } from "@/components/AlertItem";
import { RiskChip } from "@/components/RiskChip";
import type { Alert, Reading, RiskScore, Sensor, Shipment } from "@/lib/types";

interface DetailResp {
  shipment: Shipment;
  sensors: Sensor[];
  readings: Reading[];
  alerts: Alert[];
  risk: RiskScore;
}

export default function ShipmentDetail() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<DetailResp | null>(null);
  const [selSensor, setSelSensor] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/shipments/${id}`);
    if (!r.ok) return;
    setData(await r.json());
  }, [id]);

  useEffect(() => {
    load();
    const i = setInterval(load, 5000);
    return () => clearInterval(i);
  }, [load]);

  if (!data)
    return (
      <div className="card p-6 text-slate-400 text-sm">Loading shipment…</div>
    );

  const { shipment: s, sensors, readings, alerts, risk } = data;

  const filtered = selSensor
    ? readings.filter((r) => r.sensor_id === selSensor)
    : readings;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs text-slate-400 font-mono">{s.id}</div>
          <h1 className="text-2xl font-semibold tracking-tight">{s.reference}</h1>
          <p className="text-sm text-slate-400 mt-1">
            {s.carrier} · {s.origin} → {s.destination}
          </p>
        </div>
        <RiskChip risk={risk} />
      </header>

      <section className="grid md:grid-cols-3 gap-3">
        <div className="card p-4">
          <div className="text-xs text-slate-400 uppercase">Cargo Profile</div>
          <div className="text-lg capitalize">{s.cargo_profile}</div>
          <div className="text-xs text-slate-400 mt-1">
            Allowed range:{" "}
            <span className="font-mono">
              {s.min_temp_c}° to {s.max_temp_c}°C
            </span>
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-400 uppercase">Sensors</div>
          <div className="text-lg">{sensors.length}</div>
          <div className="text-xs text-slate-400 mt-1">
            Min battery:{" "}
            <span className="font-mono">
              {Math.min(...sensors.map((x) => x.battery_pct)).toFixed(0)}%
            </span>
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-400 uppercase">Risk Factors</div>
          {risk.factors.length === 0 ? (
            <div className="text-accent-ok text-sm mt-1">All clear</div>
          ) : (
            <ul className="text-xs mt-1 space-y-0.5 text-slate-400">
              {risk.factors.map((f, i) => (
                <li key={i}>· {f}</li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="card p-4">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
          <h2 className="text-sm uppercase tracking-wider text-slate-400">
            Temperature
          </h2>
          <div className="flex gap-1 flex-wrap">
            <button
              onClick={() => setSelSensor(null)}
              className={`px-2.5 py-1 rounded text-xs border transition-colors ${
                selSensor === null
                  ? "bg-accent/15 text-accent border-accent/30"
                  : "bg-ink-800 border-ink-700 text-slate-400 hover:text-white"
              }`}
            >
              All sensors
            </button>
            {sensors.map((sn) => (
              <button
                key={sn.id}
                onClick={() => setSelSensor(sn.id)}
                className={`px-2.5 py-1 rounded text-xs border transition-colors ${
                  selSensor === sn.id
                    ? "bg-accent/15 text-accent border-accent/30"
                    : "bg-ink-800 border-ink-700 text-slate-400 hover:text-white"
                }`}
              >
                {sn.label}
                <span className="ml-1 text-slate-400">
                  · {sn.battery_pct.toFixed(0)}%
                </span>
              </button>
            ))}
          </div>
        </div>
        {filtered.length > 0 ? (
          <TempChart
            readings={filtered}
            min={s.min_temp_c}
            max={s.max_temp_c}
            height={260}
          />
        ) : (
          <div className="text-sm text-slate-400 py-10 text-center">
            No readings yet — start the simulator (`npm run simulate`).
          </div>
        )}
      </section>

      <section>
        <h2 className="text-sm uppercase tracking-wider text-slate-400 mb-3">
          Alerts ({alerts.length})
        </h2>
        {alerts.length === 0 ? (
          <div className="card p-6 text-slate-400 text-sm">No alerts on this shipment.</div>
        ) : (
          <ul className="space-y-2">
            {alerts.map((a) => (
              <AlertItem key={a.id} alert={a} onAck={() => load()} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
