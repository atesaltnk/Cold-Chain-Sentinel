import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import type { Alert } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const db = getDb();
  const url = new URL(req.url);
  const ack = url.searchParams.get("ack");
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 100), 500);

  let sql = `SELECT * FROM alerts`;
  const params: unknown[] = [];
  if (ack === "0" || ack === "1") {
    sql += ` WHERE acknowledged = ?`;
    params.push(Number(ack));
  }
  sql += ` ORDER BY created_at DESC LIMIT ?`;
  params.push(limit);

  const alerts = db.prepare(sql).all(...params) as Alert[];
  return NextResponse.json({ alerts });
}

export async function POST(req: Request) {
  const db = getDb();
  let body: { id?: number; acknowledged?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  if (typeof body.id !== "number") {
    return NextResponse.json({ error: "missing_id" }, { status: 400 });
  }
  const next = body.acknowledged === false ? 0 : 1;
  const r = db
    .prepare("UPDATE alerts SET acknowledged = ? WHERE id = ?")
    .run(next, body.id);
  if (r.changes === 0) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
