import type { Alert, AlertKind, AlertSeverity, Reading, Shipment } from "./types";
import { queryAll, queryOne, run } from "./db";
import { publish } from "./events";

const SPIKE_DELTA_C = 4; // sudden change vs. previous reading
const SUSTAINED_WINDOW_READINGS = 3; // consecutive out-of-band readings → critical
const BATTERY_WARN_PCT = 30;
const BATTERY_CRIT_PCT = 10;

interface DetectInput {
  shipment: Shipment;
  reading: Reading;
  batteryPct?: number;
}

// Stateless evaluator: pulls history from DB to decide severity.
export async function detectAndPersist({ shipment, reading, batteryPct }: DetectInput): Promise<Alert[]> {
  const created: Alert[] = [];
  const ts = reading.recorded_at;

  // 1) Out-of-range temperature
  const out =
    reading.temp_c > shipment.max_temp_c
      ? { kind: "temp_high" as AlertKind, threshold: shipment.max_temp_c }
      : reading.temp_c < shipment.min_temp_c
        ? { kind: "temp_low" as AlertKind, threshold: shipment.min_temp_c }
        : null;

  if (out) {
    // Count recent consecutive out-of-band readings on this sensor
    const recent = await queryAll<{ temp_c: number }>(
      `SELECT temp_c FROM readings WHERE sensor_id = ? ORDER BY recorded_at DESC LIMIT ?`,
      [reading.sensor_id, SUSTAINED_WINDOW_READINGS]
    );

    let consecutive = 1;
    for (const r of recent) {
      if (
        (out.kind === "temp_high" && r.temp_c > shipment.max_temp_c) ||
        (out.kind === "temp_low" && r.temp_c < shipment.min_temp_c)
      ) {
        consecutive++;
      } else break;
    }
    const severity: AlertSeverity =
      consecutive >= SUSTAINED_WINDOW_READINGS ? "critical" : "warning";

    const delta = Math.abs(reading.temp_c - out.threshold).toFixed(1);
    const msg =
      out.kind === "temp_high"
        ? `Temperature ${reading.temp_c.toFixed(1)}°C exceeds max ${shipment.max_temp_c}°C by ${delta}°C`
        : `Temperature ${reading.temp_c.toFixed(1)}°C below min ${shipment.min_temp_c}°C by ${delta}°C`;

    created.push(
      await insertAlert({
        shipment_id: shipment.id,
        sensor_id: reading.sensor_id,
        kind: out.kind,
        severity,
        message: msg,
        value: reading.temp_c,
        threshold: out.threshold,
        created_at: ts
      })
    );
  }

  // 2) Spike detection vs. immediately previous reading (same sensor)
  const prev = await queryOne<{ temp_c: number; recorded_at: string }>(
    `SELECT temp_c, recorded_at FROM readings
     WHERE sensor_id = ? AND id != ? ORDER BY recorded_at DESC LIMIT 1`,
    [reading.sensor_id, reading.id]
  );

  if (prev) {
    const delta = Math.abs(reading.temp_c - prev.temp_c);
    if (delta >= SPIKE_DELTA_C) {
      created.push(
        await insertAlert({
          shipment_id: shipment.id,
          sensor_id: reading.sensor_id,
          kind: "temp_spike",
          severity: "warning",
          message: `Temperature spike of ${delta.toFixed(1)}°C in one interval (${prev.temp_c.toFixed(1)} → ${reading.temp_c.toFixed(1)})`,
          value: reading.temp_c,
          threshold: SPIKE_DELTA_C,
          created_at: ts
        })
      );
    }
  }

  // 3) Battery thresholds
  if (typeof batteryPct === "number") {
    if (batteryPct <= BATTERY_CRIT_PCT) {
      created.push(
        await insertAlert({
          shipment_id: shipment.id,
          sensor_id: reading.sensor_id,
          kind: "battery_low",
          severity: "critical",
          message: `Sensor battery critical at ${batteryPct.toFixed(0)}%`,
          value: batteryPct,
          threshold: BATTERY_CRIT_PCT,
          created_at: ts
        })
      );
    } else if (batteryPct <= BATTERY_WARN_PCT) {
      created.push(
        await insertAlert({
          shipment_id: shipment.id,
          sensor_id: reading.sensor_id,
          kind: "battery_low",
          severity: "warning",
          message: `Sensor battery low at ${batteryPct.toFixed(0)}%`,
          value: batteryPct,
          threshold: BATTERY_WARN_PCT,
          created_at: ts
        })
      );
    }
  }

  for (const a of created) publish({ type: "alert", data: a });
  return created;
}

async function insertAlert(a: Omit<Alert, "id" | "acknowledged">): Promise<Alert> {
  const info = await run(
    `INSERT INTO alerts
       (shipment_id, sensor_id, kind, severity, message, value, threshold, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [a.shipment_id, a.sensor_id, a.kind, a.severity, a.message, a.value, a.threshold, a.created_at]
  );
  return { ...a, id: Number(info.lastInsertRowid), acknowledged: 0 };
}
