import { NextResponse } from "next/server";
import { queryAll, queryOne } from "@/lib/db";
import { computeRisk } from "@/lib/risk";
import type { Alert, Reading, Sensor, Shipment } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const shipment = await queryOne<Shipment>(
    "SELECT * FROM shipments WHERE id = ?",
    [params.id]
  );
  if (!shipment) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const sensors = await queryAll<Sensor>(
    "SELECT * FROM sensors WHERE shipment_id = ? ORDER BY id",
    [params.id]
  );

  const readings = await queryAll<Reading>(
    `SELECT * FROM readings WHERE shipment_id = ?
     ORDER BY recorded_at DESC LIMIT 200`,
    [params.id]
  );

  const alerts = await queryAll<Alert>(
    `SELECT * FROM alerts WHERE shipment_id = ?
     ORDER BY created_at DESC LIMIT 50`,
    [params.id]
  );

  const risk = await computeRisk(shipment);
  return NextResponse.json({
    shipment,
    sensors,
    readings: readings.reverse(),
    alerts,
    risk
  });
}
