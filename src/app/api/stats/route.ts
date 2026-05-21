import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDb();

  const counts = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM shipments WHERE status = 'in_transit') AS in_transit,
         (SELECT COUNT(*) FROM sensors) AS sensors,
         (SELECT COUNT(*) FROM alerts WHERE acknowledged = 0) AS open_alerts,
         (SELECT COUNT(*) FROM alerts WHERE acknowledged = 0 AND severity = 'critical') AS critical_alerts,
         (SELECT COUNT(*) FROM readings WHERE recorded_at >= datetime('now', '-1 hour')) AS readings_last_hour`
    )
    .get();

  const byKind = db
    .prepare(
      `SELECT kind, COUNT(*) AS n FROM alerts
       WHERE created_at >= datetime('now', '-24 hours')
       GROUP BY kind ORDER BY n DESC`
    )
    .all();

  return NextResponse.json({ counts, alertsByKind: byKind });
}
