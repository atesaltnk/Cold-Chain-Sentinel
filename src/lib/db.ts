import { createClient, type Client, type InArgs, type InStatement } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";

let _client: Client | null = null;
let _ready: Promise<Client> | null = null;

function resolveDbUrl(): string {
  // 1. Hosted libSQL/Turso — persistent and serverless-safe. Recommended for prod.
  if (process.env.TURSO_DATABASE_URL) return process.env.TURSO_DATABASE_URL;
  // 2. Serverless host without Turso (e.g. Vercel): the filesystem is read-only,
  //    so a file DB can't be opened. Use an in-memory DB so the demo still serves
  //    seeded data instead of erroring. Data lives for the instance lifetime only.
  if (process.env.VERCEL) return ":memory:";
  // 3. Local dev: embedded SQLite file — no account needed, persists across restarts.
  return "file:./data/sentinel.db";
}

function makeClient(): Client {
  const url = resolveDbUrl();
  // libSQL does not create the parent directory for a file: URL — ensure it exists,
  // otherwise opening ./data/sentinel.db on a fresh checkout fails.
  if (url.startsWith("file:")) {
    const filePath = url.slice("file:".length);
    fs.mkdirSync(path.dirname(path.resolve(filePath)), { recursive: true });
  }
  const authToken = process.env.TURSO_AUTH_TOKEN;
  return createClient(authToken ? { url, authToken } : { url });
}

/**
 * Returns a ready-to-use libSQL client. Schema creation + seeding run exactly
 * once per server instance (memoized promise), which is safe across serverless
 * cold starts. On a bootstrap failure the memo is cleared so the next request
 * can retry instead of caching a rejected promise forever.
 */
export function getDb(): Promise<Client> {
  if (_ready) return _ready;
  _ready = bootstrap().catch((err) => {
    _ready = null;
    throw err;
  });
  return _ready;
}

async function bootstrap(): Promise<Client> {
  const db = (_client ??= makeClient());
  await initSchema(db);
  await seedIfEmpty(db);
  return db;
}

// --- query helpers ---------------------------------------------------------

/** Run a SELECT and return all rows typed as T[]. */
export async function queryAll<T>(sql: string, args: InArgs = []): Promise<T[]> {
  const db = await getDb();
  const rs = await db.execute({ sql, args });
  return rs.rows as unknown as T[];
}

/** Run a SELECT and return the first row (or undefined). */
export async function queryOne<T>(sql: string, args: InArgs = []): Promise<T | undefined> {
  const rows = await queryAll<T>(sql, args);
  return rows[0];
}

export interface RunResult {
  lastInsertRowid: number | null;
  rowsAffected: number;
}

/** Run an INSERT/UPDATE/DELETE and return affected-row metadata. */
export async function run(sql: string, args: InArgs = []): Promise<RunResult> {
  const db = await getDb();
  const rs = await db.execute({ sql, args });
  return {
    lastInsertRowid: rs.lastInsertRowid != null ? Number(rs.lastInsertRowid) : null,
    rowsAffected: rs.rowsAffected
  };
}

// --- schema + seed ---------------------------------------------------------

async function initSchema(db: Client) {
  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS shipments (
      id TEXT PRIMARY KEY,
      reference TEXT NOT NULL,
      carrier TEXT NOT NULL,
      origin TEXT NOT NULL,
      destination TEXT NOT NULL,
      cargo_profile TEXT NOT NULL,
      min_temp_c REAL NOT NULL,
      max_temp_c REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'planned',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      departed_at TEXT,
      delivered_at TEXT
    );

    CREATE TABLE IF NOT EXISTS sensors (
      id TEXT PRIMARY KEY,
      shipment_id TEXT NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      battery_pct REAL NOT NULL DEFAULT 100,
      last_seen_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_sensors_shipment ON sensors(shipment_id);

    CREATE TABLE IF NOT EXISTS readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sensor_id TEXT NOT NULL REFERENCES sensors(id) ON DELETE CASCADE,
      shipment_id TEXT NOT NULL,
      temp_c REAL NOT NULL,
      humidity_pct REAL,
      lat REAL,
      lon REAL,
      recorded_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_readings_shipment_time ON readings(shipment_id, recorded_at DESC);
    CREATE INDEX IF NOT EXISTS idx_readings_sensor_time ON readings(sensor_id, recorded_at DESC);

    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shipment_id TEXT NOT NULL,
      sensor_id TEXT,
      kind TEXT NOT NULL,
      severity TEXT NOT NULL,
      message TEXT NOT NULL,
      value REAL,
      threshold REAL,
      acknowledged INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_alerts_shipment ON alerts(shipment_id, created_at DESC);
  `);
}

async function seedIfEmpty(db: Client) {
  const rs = await db.execute("SELECT COUNT(*) AS c FROM shipments");
  const count = Number((rs.rows[0] as unknown as { c: number }).c);
  if (count > 0) return;

  const now = new Date();
  const isoOffset = (mins: number) =>
    new Date(now.getTime() - mins * 60_000).toISOString();

  const seed: Array<{
    id: string;
    reference: string;
    carrier: string;
    origin: string;
    destination: string;
    cargo_profile: "frozen" | "chilled" | "ambient" | "pharma";
    min_temp_c: number;
    max_temp_c: number;
    sensors: number;
  }> = [
    {
      id: "SHP-001",
      reference: "TR-IST-BER-0419",
      carrier: "NorthLine Logistics",
      origin: "Istanbul, TR",
      destination: "Berlin, DE",
      cargo_profile: "frozen",
      min_temp_c: -22,
      max_temp_c: -18,
      sensors: 2
    },
    {
      id: "SHP-002",
      reference: "DE-MUC-AMS-0820",
      carrier: "Rhein Cargo",
      origin: "Munich, DE",
      destination: "Amsterdam, NL",
      cargo_profile: "pharma",
      min_temp_c: 2,
      max_temp_c: 8,
      sensors: 3
    },
    {
      id: "SHP-003",
      reference: "TR-IZM-MIL-1102",
      carrier: "MedAir Express",
      origin: "Izmir, TR",
      destination: "Milan, IT",
      cargo_profile: "chilled",
      min_temp_c: 0,
      max_temp_c: 6,
      sensors: 2
    },
    {
      id: "SHP-004",
      reference: "NL-RTM-LON-0303",
      carrier: "Channel Freight",
      origin: "Rotterdam, NL",
      destination: "London, UK",
      cargo_profile: "frozen",
      min_temp_c: -25,
      max_temp_c: -18,
      sensors: 2
    }
  ];

  const statements: InStatement[] = [];
  for (const s of seed) {
    statements.push({
      sql: `INSERT INTO shipments
              (id, reference, carrier, origin, destination, cargo_profile, min_temp_c, max_temp_c, status, departed_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        s.id,
        s.reference,
        s.carrier,
        s.origin,
        s.destination,
        s.cargo_profile,
        s.min_temp_c,
        s.max_temp_c,
        "in_transit",
        isoOffset(60 + Math.floor(Math.random() * 240))
      ]
    });
    for (let i = 1; i <= s.sensors; i++) {
      statements.push({
        sql: `INSERT INTO sensors (id, shipment_id, label, battery_pct, last_seen_at)
              VALUES (?, ?, ?, ?, ?)`,
        args: [`${s.id}-S${i}`, s.id, `Bay ${i}`, 90 + Math.random() * 10, null]
      });
    }
  }

  await db.batch(statements, "write");
}
