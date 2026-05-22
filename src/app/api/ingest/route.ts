import { NextResponse } from "next/server";
import { queryOne, run } from "@/lib/db";
import { detectAndPersist } from "@/lib/anomaly";
import { publish } from "@/lib/events";
import type { IngestPayload, Reading, Shipment } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ error: "unauthorized" }, { status: 401 });
}

export async function POST(req: Request) {
  const token = process.env.SENTINEL_INGEST_TOKEN;
  if (token) {
    const got = req.headers.get("x-ingest-token");
    if (got !== token) return unauthorized();
  }

  let body: IngestPayload;
  try {
    body = (await req.json()) as IngestPayload;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (
    !body?.sensor_id ||
    !body?.shipment_id ||
    typeof body.temp_c !== "number" ||
    !Number.isFinite(body.temp_c)
  ) {
    return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
  }

  const shipment = await queryOne<Shipment>(
    "SELECT * FROM shipments WHERE id = ?",
    [body.shipment_id]
  );
  if (!shipment) {
    return NextResponse.json({ error: "unknown_shipment" }, { status: 404 });
  }

  const sensor = await queryOne<{ id: string }>(
    "SELECT id FROM sensors WHERE id = ? AND shipment_id = ?",
    [body.sensor_id, body.shipment_id]
  );
  if (!sensor) {
    return NextResponse.json({ error: "unknown_sensor" }, { status: 404 });
  }

  const recordedAt = body.recorded_at ?? new Date().toISOString();

  const info = await run(
    `INSERT INTO readings
       (sensor_id, shipment_id, temp_c, humidity_pct, lat, lon, recorded_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      body.sensor_id,
      body.shipment_id,
      body.temp_c,
      body.humidity_pct ?? null,
      body.lat ?? null,
      body.lon ?? null,
      recordedAt
    ]
  );

  if (typeof body.battery_pct === "number") {
    await run("UPDATE sensors SET battery_pct = ?, last_seen_at = ? WHERE id = ?", [
      body.battery_pct,
      recordedAt,
      body.sensor_id
    ]);
  } else {
    await run("UPDATE sensors SET last_seen_at = ? WHERE id = ?", [
      recordedAt,
      body.sensor_id
    ]);
  }

  const reading: Reading = {
    id: Number(info.lastInsertRowid),
    sensor_id: body.sensor_id,
    shipment_id: body.shipment_id,
    temp_c: body.temp_c,
    humidity_pct: body.humidity_pct ?? null,
    lat: body.lat ?? null,
    lon: body.lon ?? null,
    recorded_at: recordedAt
  };
  publish({ type: "reading", data: reading });

  const alerts = await detectAndPersist({
    shipment,
    reading,
    batteryPct: body.battery_pct
  });

  return NextResponse.json({ ok: true, reading, alerts });
}
