"use client";

import type { Alert } from "@/lib/types";
import { useState } from "react";

const sevCls: Record<Alert["severity"], string> = {
  info: "border-accent/30 text-accent bg-accent/10",
  warning: "border-accent-warm/40 text-accent-warm bg-accent-warm/10",
  critical: "border-accent-danger/50 text-accent-danger bg-accent-danger/10"
};

export function AlertItem({
  alert,
  onAck
}: {
  alert: Alert;
  onAck?: (id: number) => void;
}) {
  const [busy, setBusy] = useState(false);
  const ack = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await fetch("/api/alerts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: alert.id, acknowledged: true })
      });
      onAck?.(alert.id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="card p-3 flex items-start gap-3">
      <span className={`chip ${sevCls[alert.severity]} mt-0.5 capitalize`}>
        {alert.severity}
      </span>
      <div className="flex-1 min-w-0">
        <div className="text-sm">{alert.message}</div>
        <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap gap-x-3">
          <span>{new Date(alert.created_at).toLocaleString()}</span>
          <span className="font-mono">{alert.shipment_id}</span>
          {alert.sensor_id && <span className="font-mono">{alert.sensor_id}</span>}
          <span className="uppercase tracking-wide">{alert.kind.replace("_", " ")}</span>
        </div>
      </div>
      {!alert.acknowledged && (
        <button onClick={ack} disabled={busy} className="btn text-xs">
          {busy ? "…" : "Acknowledge"}
        </button>
      )}
      {alert.acknowledged === 1 && (
        <span className="chip border-ink-600 text-slate-400 bg-ink-800">Ack’d</span>
      )}
    </li>
  );
}
