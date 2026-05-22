import type { RiskScore, Shipment } from "./types";
import { queryAll, queryOne } from "./db";

// Weighted scoring across recent excursions, alert volume,
// sensor staleness and battery health. 0 = healthy, 100 = critical.
export async function computeRisk(shipment: Shipment): Promise<RiskScore> {
  const factors: string[] = [];
  let score = 0;

  const recentExcursion = await queryOne<{ rate: number | null; n: number }>(
    `SELECT
       AVG(CASE WHEN temp_c > ? OR temp_c < ? THEN 1.0 ELSE 0.0 END) AS rate,
       COUNT(*) AS n
     FROM readings
     WHERE shipment_id = ?
       AND recorded_at >= datetime('now', '-30 minutes')`,
    [shipment.max_temp_c, shipment.min_temp_c, shipment.id]
  );

  if (recentExcursion && recentExcursion.n > 0 && recentExcursion.rate !== null) {
    const r = recentExcursion.rate;
    if (r > 0) {
      const pts = Math.min(45, Math.round(r * 60));
      score += pts;
      factors.push(`${Math.round(r * 100)}% of last 30 min out of band (+${pts})`);
    }
  } else {
    factors.push("No recent readings");
    score += 15;
  }

  const alerts = await queryAll<{ severity: string; n: number }>(
    `SELECT severity, COUNT(*) AS n
     FROM alerts
     WHERE shipment_id = ?
       AND created_at >= datetime('now', '-2 hours')
       AND acknowledged = 0
     GROUP BY severity`,
    [shipment.id]
  );

  for (const a of alerts) {
    if (a.severity === "critical") {
      const pts = Math.min(30, a.n * 12);
      score += pts;
      factors.push(`${a.n} critical alert${a.n > 1 ? "s" : ""} open (+${pts})`);
    } else if (a.severity === "warning") {
      const pts = Math.min(15, a.n * 4);
      score += pts;
      factors.push(`${a.n} warning alert${a.n > 1 ? "s" : ""} open (+${pts})`);
    }
  }

  const battery = await queryOne<{ min_bat: number | null }>(
    `SELECT MIN(battery_pct) AS min_bat
     FROM sensors WHERE shipment_id = ?`,
    [shipment.id]
  );

  if (battery && battery.min_bat !== null) {
    if (battery.min_bat <= 10) {
      score += 12;
      factors.push(`Sensor battery ${battery.min_bat.toFixed(0)}% (+12)`);
    } else if (battery.min_bat <= 30) {
      score += 5;
      factors.push(`Sensor battery ${battery.min_bat.toFixed(0)}% (+5)`);
    }
  }

  const stale = await queryOne<{ n: number }>(
    `SELECT COUNT(*) AS n
     FROM sensors
     WHERE shipment_id = ?
       AND (last_seen_at IS NULL
            OR last_seen_at < datetime('now', '-5 minutes'))`,
    [shipment.id]
  );

  if (stale && stale.n > 0) {
    const pts = Math.min(20, stale.n * 8);
    score += pts;
    factors.push(`${stale.n} sensor${stale.n > 1 ? "s" : ""} offline (+${pts})`);
  }

  score = Math.max(0, Math.min(100, score));
  const band: RiskScore["band"] =
    score >= 70 ? "critical" : score >= 40 ? "at_risk" : score >= 15 ? "watch" : "ok";

  return { shipment_id: shipment.id, score, band, factors };
}
