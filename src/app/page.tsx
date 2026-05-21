"use client";

import { useCallback, useEffect, useState } from "react";
import { StatCard } from "@/components/StatCard";
import { ShipmentCard } from "@/components/ShipmentCard";
import { AlertItem } from "@/components/AlertItem";
import type { Alert, RiskScore, Shipment } from "@/lib/types";

interface ShipmentRow extends Shipment {
  sensor_count: number;
  latest_temp_c: number | null;
  latest_recorded_at: string | null;
  risk: RiskScore;
}

interface Stats {
  counts: {
    in_transit: number;
    sensors: number;
    open_alerts: number;
    critical_alerts: number;
    readings_last_hour: number;
  };
}

export default function DashboardPage() {
  const [shipments, setShipments] = useState<ShipmentRow[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);

  const reload = useCallback(async () => {
    const [s, a, st] = await Promise.all([
      fetch("/api/shipments").then((r) => r.json()),
      fetch("/api/alerts?ack=0&limit=10").then((r) => r.json()),
      fetch("/api/stats").then((r) => r.json())
    ]);
    setShipments(s.shipments ?? []);
    setAlerts(a.alerts ?? []);
    setStats(st);
  }, []);

  useEffect(() => {
    reload();
    const id = setInterval(reload, 8000);
    return () => clearInterval(id);
  }, [reload]);

  useEffect(() => {
    const es = new EventSource("/api/stream");
    let pending = false;
    const schedule = () => {
      if (pending) return;
      pending = true;
      setTimeout(() => {
        pending = false;
        reload();
      }, 1200);
    };
    es.addEventListener("reading", schedule);
    es.addEventListener("alert", schedule);
    return () => es.close();
  }, [reload]);

  const c = stats?.counts;

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Operations Dashboard</h1>
          <p className="text-sm text-slate-400 mt-1">
            Live view across all monitored shipments — temperature, alerts, and risk.
          </p>
        </div>
      </header>

      <section className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard label="In Transit" value={c?.in_transit ?? "—"} hint="active shipments" />
        <StatCard label="Sensors" value={c?.sensors ?? "—"} hint="reporting" />
        <StatCard
          label="Readings / hr"
          value={c?.readings_last_hour ?? "—"}
          hint="last 60 min"
        />
        <StatCard
          label="Open Alerts"
          value={c?.open_alerts ?? "—"}
          tone={c && c.open_alerts > 0 ? "warn" : "ok"}
        />
        <StatCard
          label="Critical"
          value={c?.critical_alerts ?? "—"}
          tone={c && c.critical_alerts > 0 ? "danger" : "ok"}
          hint="unacknowledged"
        />
      </section>

      <section>
        <h2 className="text-sm uppercase tracking-wider text-slate-400 mb-3">
          Active Shipments
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {shipments.length === 0 && (
            <div className="card p-6 text-slate-400 text-sm">No shipments yet.</div>
          )}
          {shipments.map((s) => (
            <ShipmentCard key={s.id} shipment={s} />
          ))}
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm uppercase tracking-wider text-slate-400">
            Recent Alerts
          </h2>
          <a href="/alerts" className="text-xs text-accent hover:underline">
            View all →
          </a>
        </div>
        {alerts.length === 0 ? (
          <div className="card p-6 text-slate-400 text-sm">
            No open alerts. All shipments within thresholds.
          </div>
        ) : (
          <ul className="space-y-2">
            {alerts.map((a) => (
              <AlertItem
                key={a.id}
                alert={a}
                onAck={(id) => setAlerts((xs) => xs.filter((x) => x.id !== id))}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
