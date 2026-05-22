# Architecture

This document explains the engineering rationale behind Cold-Chain Sentinel — what is in the box, what is intentionally *not* in the box, and the trade-offs each choice makes. The goal is to keep the system small enough to run on a laptop while still demonstrating the architecture patterns real cold-chain platforms use.

## 1. System view

```
┌──────────────────────┐
│  Virtual sensors     │   one process, N sensors, mean-reverting + faults
│  (scripts/simulator) │
└─────────┬────────────┘
          │ HTTP POST /api/ingest  (JSON body, optional token header)
          ▼
┌──────────────────────────────────────────────────────────────────┐
│  Next.js API route  src/app/api/ingest/route.ts                 │
│   1. validate payload                                            │
│   2. INSERT into readings                                        │
│   3. UPDATE sensors.last_seen_at, battery_pct                    │
│   4. publish StreamEvent("reading")                              │
│   5. run anomaly detector → INSERT alerts → publish("alert")     │
└─────────┬────────────────────────────────────────────────────────┘
          │
          ▼
┌──────────────────────┐    ┌───────────────────────────┐
│  libSQL / SQLite     │    │  In-process EventEmitter  │
│  shipments / sensors │    │  (singleton)              │
│  readings / alerts   │    └─────────┬─────────────────┘
└──────────────────────┘              │
                                       ▼
                              SSE  /api/stream
                                       │
                                       ▼
                             ┌───────────────────┐
                             │  Browser dashboard │
                             └───────────────────┘
```

## 2. Why Next.js (full-stack, single process)?

- One process = one repository = trivial local setup. The graders / interviewers should be able to clone, `npm install`, `npm run dev`, and have a working system.
- App-router API routes give us typed handlers, streaming responses (needed for SSE), and Node-runtime escape hatches (`runtime = "nodejs"`) for the libSQL client.
- Splitting into a separate Express backend would be more "enterprise" but would double the boot time and add a CORS surface for no architectural learning.

## 3. Why libSQL / SQLite (not Postgres)?

The data layer uses **libSQL** (`@libsql/client`), the SQLite-compatible fork behind Turso. One client covers both environments:

- **Local dev — embedded file.** With no env vars set the client opens `file:./data/sentinel.db`. Zero deployment: no daemon, no Docker, no credentials.
- **Production (Vercel) — remote Turso.** Set `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` and the same code talks to a hosted libSQL database over HTTP. This is what makes the app work on serverless platforms whose filesystem is read-only — a plain `better-sqlite3` file would fail there.
- **Vercel without Turso — in-memory fallback.** If no Turso URL is set on a serverless host, the client opens an in-memory DB (`:memory:`) instead of trying to write a file to a read-only disk. The seeded demo still renders; data just doesn't persist across cold starts. `src/lib/db.ts:resolveDbUrl()` picks the right URL per environment.

All DB access goes through three narrow async helpers (`queryAll`, `queryOne`, `run`) plus a memoized `getDb()` that creates the client and runs schema + seed exactly once per instance — safe across serverless cold starts.

The schema (`src/lib/db.ts`) and indexes (`idx_readings_shipment_time`, `idx_readings_sensor_time`, `idx_alerts_shipment`) are written so the same shape ports cleanly to Postgres or TimescaleDB later — `readings` is already a candidate hypertable.

## 4. Real-time: Server-Sent Events, not WebSockets

The data flow is one-way: server → dashboard. SSE is the right primitive when:

- traffic is unidirectional,
- you want to pierce corporate proxies (it's plain HTTP),
- you want automatic browser-side reconnection (the `EventSource` standard does it for you),
- you don't need binary frames.

A heartbeat comment (`: hb`) is sent every 25 seconds so reverse proxies don't time the connection out. The route subscribes to a process-wide singleton `EventEmitter` (cached on `globalThis` so Next.js HMR doesn't double-bind it).

If the project later needs dispatcher → driver messaging, swap SSE for WebSockets behind the same `bus()` abstraction.

> **Serverless caveat.** The `EventEmitter` bus is per-instance. On a single long-running server (local `npm run start`, a VM, or a container) ingest and the SSE stream share one process, so push is instant. On Vercel's serverless functions ingest and `/api/stream` may run in different instances, so events won't bridge — but the dashboard also polls every 8 s (`setInterval(reload, 8000)`), so it stays live regardless. To get instant push on serverless, replace `bus()` with Redis pub/sub (e.g. Upstash) behind the same interface.

## 5. Anomaly engine

Three independent detectors run on every reading (`src/lib/anomaly.ts`):

1. **Out-of-range temperature.** Compares the reading against the shipment's `min_temp_c` / `max_temp_c`. To suppress false alarms it counts how many consecutive readings on the same sensor have been out of band:
   - 1 reading → `warning`
   - ≥3 consecutive readings → `critical`
2. **Spike detector.** Compares the new reading against the previous one on the same sensor; a jump ≥ 4 °C in one interval emits a `temp_spike` warning. Catches door-open / mishandling events even when the absolute value is still in band.
3. **Battery thresholds.** ≤30% → warning, ≤10% → critical.

The engine is **stateless** — it re-queries the recent window per reading. That's slower than maintaining sliding windows in memory, but it survives restarts, scales horizontally if you ever shard, and is trivial to unit-test.

## 6. Risk score

`src/lib/risk.ts` computes a 0–100 score per shipment as a sum of weighted contributions:

| Factor | Weight |
| --- | --- |
| Share of last-30-minutes readings outside band | up to +45 |
| Open critical alerts (last 2 h) | +12 each, cap +30 |
| Open warning alerts (last 2 h) | +4 each, cap +15 |
| Worst sensor battery | +5 / +12 |
| Sensors offline >5 min | +8 each, cap +20 |
| No recent readings at all | +15 |

Every contribution is appended to `factors[]` so the dashboard can render *why* a shipment is red — a deliberate choice to keep the algorithm **explainable**. Bands: `ok < 15 ≤ watch < 40 ≤ at_risk < 70 ≤ critical`.

## 7. Simulator

The simulator (`scripts/simulator.ts`) is a deliberate part of the project, not a placeholder. It demonstrates:

- mean-reverting stochastic process (Ornstein-Uhlenbeck-style) — the realistic way to model a controlled environment with noise,
- discrete fault injection (`door_open`, `fridge_fail`, `battery_die`) so the anomaly engine has interesting work to do during a demo,
- the same HTTP contract a real device would use, so swapping in a Raspberry Pi or an ESP32 is a "change the URL" exercise.

## 8. What's intentionally out of scope

| Not included | Why |
| --- | --- |
| AuthN / multi-tenant | Would dominate code volume; trivially addable on top of the existing routes. |
| Live map | Pulls in a heavy dep (Leaflet/Mapbox). Sensor GPS is already in the API; UI can be added later. |
| Push notifications | Would require third-party API keys; the rule above bans paid APIs. |
| Forecasting | Listed as future work — the data path is already ready to feed a model. |

## 9. Performance envelope

On a laptop:

- 9 seeded sensors × 1 reading every 2 s = ~16 000 rows/hour. libSQL/SQLite handles ~30× that without breaking a sweat.
- Each ingest is one INSERT + one UPDATE + ≤3 small SELECTs + ≤3 INSERTs — a handful of statements per reading.
- SSE listeners are O(1) per connected dashboard.

For production volumes you would (a) move `readings` to Postgres/Timescale, (b) push ingest through a queue (NATS / Kafka), and (c) replace the in-process `EventEmitter` with Redis pub/sub. The interface boundaries (`getDb()`, `bus()`) are deliberately narrow to make those swaps mechanical.
