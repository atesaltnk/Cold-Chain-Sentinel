import { EventEmitter } from "node:events";
import type { StreamEvent } from "./types";

// Singleton event bus shared by ingest API and SSE stream.
// Survives HMR reloads in dev via globalThis caching.
const g = globalThis as unknown as { __sentinelBus?: EventEmitter };

export function bus(): EventEmitter {
  if (!g.__sentinelBus) {
    const e = new EventEmitter();
    e.setMaxListeners(0);
    g.__sentinelBus = e;
  }
  return g.__sentinelBus;
}

export function publish(event: StreamEvent): void {
  bus().emit("event", event);
}
