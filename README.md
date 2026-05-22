# Cold-Chain Sentinel

<p align="center">
  <img src="https://r.resimlink.com/HJ8Rm9zylv.png" alt="Project Preview" width="100%">
</p>

Sensor-to-cloud cold-chain temperature monitoring platform with real-time anomaly detection, risk scoring, and alerting.

Virtual sensors stream temperature/battery/GPS readings into Next.js API routes. Each reading is persisted, evaluated by a stateless anomaly engine (out-of-range, spike, low-battery), and pushed to a live dashboard. A weighted 0–100 risk score explains *why* each shipment is healthy or at risk.

## Tech stack

- **Next.js 14** (App Router) — full-stack: UI, API routes, and SSE streaming in one process
- **libSQL / SQLite** via `@libsql/client` — embedded file locally, hosted [Turso](https://turso.tech) in production
- **Recharts** — temperature history charts
- **TypeScript** end to end

## Run locally

```bash
npm install
cp .env.example .env        # defaults are fine for local dev
npm run dev                 # http://localhost:3000
```

With no env vars set, the app uses an embedded SQLite file at `./data/sentinel.db` and seeds 4 shipments / 9 sensors on first run.

To feed live data, run the sensor simulator in a second terminal:

```bash
npm run simulate
```

## Deploy to Vercel

Vercel's serverless filesystem is read-only, so a local SQLite file can't be used in production. The app handles this automatically:

- **No config** → falls back to an in-memory database, so the deployed demo still shows seeded shipments and works within an instance. Data is **not** persisted across cold starts.
- **With Turso** → a hosted libSQL database; data persists and is shared across instances (recommended).

To enable persistence with Turso:

1. **Create a Turso database** ([install the CLI](https://docs.turso.tech/cli/installation)):
   ```bash
   turso db create cold-chain-sentinel
   turso db show cold-chain-sentinel --url      # → TURSO_DATABASE_URL
   turso db tokens create cold-chain-sentinel   # → TURSO_AUTH_TOKEN
   ```
2. **In Vercel → Project → Settings → Environment Variables**, add:
   - `TURSO_DATABASE_URL`
   - `TURSO_AUTH_TOKEN`
   - *(optional)* `SENTINEL_INGEST_TOKEN` — shared secret required on the ingest endpoint
3. **Deploy.** Schema + seed data are created automatically on the first request.

To stream simulated data into the deployed app, point the simulator at it:

```bash
SENTINEL_API_URL=https://<your-app>.vercel.app npm run simulate
```

## Environment variables

| Variable | Purpose | Default |
| --- | --- | --- |
| `TURSO_DATABASE_URL` | Hosted libSQL URL (production) | local: `file:./data/sentinel.db` · Vercel: in-memory |
| `TURSO_AUTH_TOKEN` | Turso auth token (production) | — |
| `SENTINEL_API_URL` | Target the simulator posts to | `http://localhost:3000` |
| `SENTINEL_INGEST_TOKEN` | Optional shared secret for `/api/ingest` | empty (open) |
| `SIM_INTERVAL_MS` | Simulator cadence per sensor | `2000` |

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — design rationale and trade-offs
- [`docs/API.md`](docs/API.md) — API reference
