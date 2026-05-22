import { NextResponse } from "next/server";
import { queryAll, queryOne } from "@/lib/db";
import { computeRisk } from "@/lib/risk";
import type { Shipment } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await queryAll<Shipment>(
    `SELECT * FROM shipments ORDER BY
       CASE status WHEN 'in_transit' THEN 0 WHEN 'planned' THEN 1 WHEN 'delivered' THEN 2 ELSE 3 END,
       created_at DESC`
  );

  const enriched = await Promise.all(
    rows.map(async (s) => {
      const sensors = await queryOne<{ n: number }>(
        "SELECT COUNT(*) AS n FROM sensors WHERE shipment_id = ?",
        [s.id]
      );
      const latest = await queryOne<{ temp_c: number; recorded_at: string }>(
        `SELECT temp_c, recorded_at FROM readings
         WHERE shipment_id = ? ORDER BY recorded_at DESC LIMIT 1`,
        [s.id]
      );
      const risk = await computeRisk(s);
      return {
        ...s,
        sensor_count: sensors?.n ?? 0,
        latest_temp_c: latest?.temp_c ?? null,
        latest_recorded_at: latest?.recorded_at ?? null,
        risk
      };
    })
  );

  return NextResponse.json({ shipments: enriched });
}
