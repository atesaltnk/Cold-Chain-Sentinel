# HTTP API

All endpoints live under the running Next.js server (default `http://localhost:3000`).
All responses are JSON unless noted otherwise. All timestamps are ISO 8601 in UTC.

## `POST /api/ingest`

Submit one sensor reading.

If the env var `SENTINEL_INGEST_TOKEN` is set on the server, requests must include the matching value in the `X-Ingest-Token` header.

**Request body**

```json
{
  "sensor_id": "SHP-001-S1",
  "shipment_id": "SHP-001",
  "temp_c": -19.4,
  "humidity_pct": 51.2,
  "battery_pct": 87.5,
  "lat": 41.0082,
  "lon": 28.9784,
  "recorded_at": "2026-05-19T10:14:02.000Z"
}
```

`humidity_pct`, `battery_pct`, `lat`, `lon`, `recorded_at` are optional.

**Response 200**

```json
{
  "ok": true,
  "reading": { "id": 1234, "sensor_id": "...", "temp_c": -19.4, "..." : "..." },
  "alerts": [
    { "id": 42, "severity": "warning", "kind": "temp_high", "message": "..." }
  ]
}
```

**Errors**

| Status | Body | Cause |
| --- | --- | --- |
| 400 | `{ "error": "invalid_payload" }` | missing `sensor_id` / `shipment_id` / numeric `temp_c` |
| 401 | `{ "error": "unauthorized" }` | token mismatch |
| 404 | `{ "error": "unknown_shipment" \| "unknown_sensor" }` | foreign key check failed |

## `GET /api/shipments`

List all shipments, enriched with latest temp and risk score.

```json
{
  "shipments": [
    {
      "id": "SHP-002",
      "reference": "DE-MUC-AMS-0820",
      "carrier": "Rhein Cargo",
      "origin": "Munich, DE",
      "destination": "Amsterdam, NL",
      "cargo_profile": "pharma",
      "min_temp_c": 2,
      "max_temp_c": 8,
      "status": "in_transit",
      "sensor_count": 3,
      "latest_temp_c": 5.2,
      "latest_recorded_at": "2026-05-19T10:14:02Z",
      "risk": {
        "shipment_id": "SHP-002",
        "score": 12,
        "band": "ok",
        "factors": []
      }
    }
  ]
}
```

## `GET /api/shipments/:id`

One shipment plus its sensors, last 200 readings (oldest → newest), last 50 alerts, and the current risk score.

```json
{
  "shipment": { "...": "..." },
  "sensors": [{ "id": "SHP-001-S1", "label": "Bay 1", "battery_pct": 87.5, "last_seen_at": "..." }],
  "readings": [ { "id": 1, "temp_c": -19.7, "recorded_at": "..." } ],
  "alerts":   [ { "id": 1, "severity": "warning", "kind": "temp_high", "message": "...", "acknowledged": 0 } ],
  "risk":     { "score": 0, "band": "ok", "factors": [] }
}
```

Returns `404 { "error": "not_found" }` if the id is unknown.

## `GET /api/alerts`

Query string:

- `ack=0` (open only) / `ack=1` (acknowledged only). Omit for both.
- `limit=N` (default 100, max 500).

```json
{ "alerts": [ { "id": 1, "severity": "critical", "...": "..." } ] }
```

## `POST /api/alerts`

Acknowledge / un-acknowledge.

```json
{ "id": 42, "acknowledged": true }
```

Returns `{ "ok": true }` or `404 { "error": "not_found" }`.

## `GET /api/stats`

Fleet-wide counters used by the dashboard header.

```json
{
  "counts": {
    "in_transit": 4,
    "sensors": 9,
    "open_alerts": 2,
    "critical_alerts": 1,
    "readings_last_hour": 1247
  },
  "alertsByKind": [
    { "kind": "temp_high", "n": 6 },
    { "kind": "battery_low", "n": 1 }
  ]
}
```

## `GET /api/stream`

Server-Sent Events stream. Three event types:

| Event | Payload |
| --- | --- |
| `reading` | a `Reading` object — sent for every successful ingest |
| `alert` | an `Alert` object — sent when the anomaly engine emits one |
| `shipment` | a `Shipment` object — reserved for shipment lifecycle updates |

Client example:

```js
const es = new EventSource("/api/stream");
es.addEventListener("reading", (e) => {
  const r = JSON.parse(e.data);
  console.log("temp", r.temp_c);
});
```

The server sends a `: hb` comment line every 25 seconds to keep proxies from idling the connection out.
