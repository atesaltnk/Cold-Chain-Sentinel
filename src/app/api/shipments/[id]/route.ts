import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { computeRisk } from "@/lib/risk";
import type { Reading, Sensor, Shipment } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const db = getDb();
  const shipment = db
    .prepare("SELECT * FROM shipments WHERE id = ?")
    .get(params.id) as Shipment | undefined;
  if (!shipment) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const sensors = db
    .prepare("SELECT * FROM sensors WHERE shipment_id = ? ORDER BY id")
    .all(params.id) as Sensor[];

  const readings = db
    .prepare(
      `SELECT * FROM readings WHERE shipment_id = ?
       ORDER BY recorded_at DESC LIMIT 200`
    )
    .all(params.id) as Reading[];

  const alerts = db
    .prepare(
      `SELECT * FROM alerts WHERE shipment_id = ?
       ORDER BY created_at DESC LIMIT 50`
    )
    .all(params.id);

  const risk = computeRisk(shipment);
  return NextResponse.json({
    shipment,
    sensors,
    readings: readings.reverse(),
    alerts,
    risk
  });
}
