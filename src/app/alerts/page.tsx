"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertItem } from "@/components/AlertItem";
import type { Alert } from "@/lib/types";

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [filter, setFilter] = useState<"open" | "all">("open");

  const load = useCallback(async () => {
    const q = filter === "open" ? "?ack=0&limit=200" : "?limit=200";
    const r = await fetch(`/api/alerts${q}`).then((x) => x.json());
    setAlerts(r.alerts ?? []);
  }, [filter]);

  useEffect(() => {
    load();
    const id = setInterval(load, 6000);
    return () => clearInterval(id);
  }, [load]);

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Alerts</h1>
          <p className="text-sm text-slate-400 mt-1">
            {alerts.length} {filter === "open" ? "open" : "total"} ·
            updated live
          </p>
        </div>
        <div className="flex gap-1">
          {(["open", "all"] as const).map((k) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`px-3 py-1.5 rounded-md text-sm border capitalize transition-colors ${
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

      {alerts.length === 0 ? (
        <div className="card p-6 text-slate-400 text-sm">
          {filter === "open" ? "No open alerts." : "No alerts recorded."}
        </div>
      ) : (
        <ul className="space-y-2">
          {alerts.map((a) => (
            <AlertItem
              key={a.id}
              alert={a}
              onAck={() =>
                setAlerts((xs) =>
                  filter === "open"
                    ? xs.filter((x) => x.id !== a.id)
                    : xs.map((x) =>
                        x.id === a.id ? { ...x, acknowledged: 1 } : x
                      )
                )
              }
            />
          ))}
        </ul>
      )}
    </div>
  );
}
