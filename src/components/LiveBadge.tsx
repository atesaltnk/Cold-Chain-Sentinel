"use client";

import { useEffect, useRef, useState } from "react";

export function LiveBadge() {
  const [status, setStatus] = useState<"connecting" | "live" | "down">(
    "connecting"
  );
  const [events, setEvents] = useState(0);
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    const es = new EventSource("/api/stream");
    esRef.current = es;
    es.onopen = () => setStatus("live");
    es.onerror = () => setStatus("down");
    const bump = () => setEvents((n) => n + 1);
    es.addEventListener("reading", bump);
    es.addEventListener("alert", bump);
    es.addEventListener("shipment", bump);
    return () => {
      es.close();
    };
  }, []);

  const color =
    status === "live"
      ? "text-accent-ok"
      : status === "down"
        ? "text-accent-danger"
        : "text-accent-warm";

  return (
    <div className="flex items-center gap-2 text-xs">
      <span className={`pulse-dot ${color}`} style={{ background: "currentColor" }} />
      <span className="text-slate-400">
        {status === "live" ? "Live stream" : status === "down" ? "Disconnected" : "Connecting…"}
      </span>
      <span className="text-slate-400/70 tabular-nums">· {events} events</span>
    </div>
  );
}
