import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";

let _db: Database.Database | null = null;

function dbPath(): string {
  const raw = process.env.SENTINEL_DB_PATH || "./data/sentinel.db";
  return path.resolve(process.cwd(), raw);
}

export function getDb(): Database.Database {
  if (_db) return _db;
  const p = dbPath();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const db = new Database(p);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  initSchema(db);
  seedIfEmpty(db);
  _db = db;
  return db;
}

function initSchema(db: Database.Database) {
  db.exec(`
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

function seedIfEmpty(db: Database.Database) {
  const count = db.prepare("SELECT COUNT(*) AS c FROM shipments").get() as { c: number };
  if (count.c > 0) return;

  const insertShipment = db.prepare(`
    INSERT INTO shipments
      (id, reference, carrier, origin, destination, cargo_profile, min_temp_c, max_temp_c, status, departed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertSensor = db.prepare(`
    INSERT INTO sensors (id, shipment_id, label, battery_pct, last_seen_at)
    VALUES (?, ?, ?, ?, ?)
  `);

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

  const insertMany = db.transaction(() => {
    for (const s of seed) {
      insertShipment.run(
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
      );
      for (let i = 1; i <= s.sensors; i++) {
        insertSensor.run(
          `${s.id}-S${i}`,
          s.id,
          `Bay ${i}`,
          90 + Math.random() * 10,
          null
        );
      }
    }
  });
  insertMany();
}
