/**
 * Cold-Chain Sentinel — sensor simulator.
 *
 * Spawns a virtual sensor per shipment+sensor pair returned from the API.
 * Each sensor:
 *   - holds a target temperature near the midpoint of the cargo profile,
 *   - drifts with Ornstein-Uhlenbeck-style mean reversion + Gaussian noise,
 *   - drains battery slowly,
 *   - occasionally injects faults (door open, refrigeration failure, dead battery)
 *     so the anomaly engine has something interesting to detect.
 *
 * Configure via env:
 *   SENTINEL_API_URL     (default http://localhost:3000)
 *   SIM_INTERVAL_MS      (default 2000)
 *   SENTINEL_INGEST_TOKEN (matches server-side token if set)
 */

interface ApiShipment {
  id: string;
  min_temp_c: number;
  max_temp_c: number;
  sensor_count: number;
}

interface ApiSensor {
  id: string;
  shipment_id: string;
  battery_pct: number;
}

interface ApiShipmentDetail {
  shipment: { id: string; min_temp_c: number; max_temp_c: number };
  sensors: ApiSensor[];
}

const API = (process.env.SENTINEL_API_URL ?? "http://localhost:3000").replace(
  /\/$/,
  ""
);
const INTERVAL = Number(process.env.SIM_INTERVAL_MS ?? 2000);
const TOKEN = process.env.SENTINEL_INGEST_TOKEN ?? "";

type FaultKind = "door_open" | "fridge_fail" | "battery_die" | null;

interface VirtualSensor {
  sensorId: string;
  shipmentId: string;
  target: number;       // setpoint °C
  min: number;
  max: number;
  current: number;      // current temp
  battery: number;      // %
  fault: FaultKind;
  faultEnds: number;    // epoch ms
  lat: number;
  lon: number;
  driftLat: number;
  driftLon: number;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const gauss = () => {
  const u = 1 - Math.random();
  const v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

async function fetchSensors(): Promise<VirtualSensor[]> {
  const r = await fetch(`${API}/api/shipments`);
  if (!r.ok) throw new Error(`shipments fetch failed: ${r.status}`);
  const data = (await r.json()) as { shipments: ApiShipment[] };

  const out: VirtualSensor[] = [];
  for (const s of data.shipments) {
    const detail = (await fetch(`${API}/api/shipments/${s.id}`).then((x) =>
      x.json()
    )) as ApiShipmentDetail;
    const mid = (detail.shipment.min_temp_c + detail.shipment.max_temp_c) / 2;
    for (const sn of detail.sensors) {
      out.push({
        sensorId: sn.id,
        shipmentId: s.id,
        target: mid,
        min: detail.shipment.min_temp_c,
        max: detail.shipment.max_temp_c,
        current: mid + gauss() * 0.4,
        battery: sn.battery_pct,
        fault: null,
        faultEnds: 0,
        lat: rand(40, 52),
        lon: rand(5, 30),
        driftLat: rand(-0.001, 0.001),
        driftLon: rand(-0.001, 0.001)
      });
    }
  }
  return out;
}

function maybeStartFault(v: VirtualSensor) {
  if (v.fault) return;
  // ~0.5% chance per tick per sensor to start a fault
  if (Math.random() > 0.005) return;
  const dice = Math.random();
  if (dice < 0.55) {
    v.fault = "door_open";
    v.faultEnds = Date.now() + rand(20_000, 60_000);
  } else if (dice < 0.9) {
    v.fault = "fridge_fail";
    v.faultEnds = Date.now() + rand(40_000, 90_000);
  } else {
    v.fault = "battery_die";
    v.faultEnds = Date.now() + rand(60_000, 120_000);
  }
}

function tick(v: VirtualSensor) {
  const now = Date.now();
  if (v.fault && now > v.faultEnds) {
    v.fault = null;
  } else {
    maybeStartFault(v);
  }

  // Mean reversion towards target with noise
  const dt = INTERVAL / 1000;
  const theta = 0.25; // pull strength
  const sigma = 0.35; // noise scale
  let drift = theta * (v.target - v.current) * dt + sigma * gauss() * Math.sqrt(dt);

  if (v.fault === "door_open") drift += 0.6;          // warming
  if (v.fault === "fridge_fail") drift += 1.1;        // warming hard
  if (v.fault === "battery_die") v.battery -= 5;      // crashing battery

  v.current += drift;
  if (!v.fault) {
    v.battery = Math.max(0, v.battery - rand(0.005, 0.03));
  } else if (v.fault !== "battery_die") {
    v.battery = Math.max(0, v.battery - rand(0.02, 0.08));
  }

  // Geo drift
  v.lat += v.driftLat + gauss() * 0.0001;
  v.lon += v.driftLon + gauss() * 0.0001;
}

async function postReading(v: VirtualSensor) {
  const body = {
    sensor_id: v.sensorId,
    shipment_id: v.shipmentId,
    temp_c: Number(v.current.toFixed(2)),
    humidity_pct: Number((50 + gauss() * 4).toFixed(1)),
    battery_pct: Number(v.battery.toFixed(1)),
    lat: Number(v.lat.toFixed(5)),
    lon: Number(v.lon.toFixed(5)),
    recorded_at: new Date().toISOString()
  };
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (TOKEN) headers["x-ingest-token"] = TOKEN;
  const r = await fetch(`${API}/api/ingest`, {
    method: "POST",
    headers,
    body: JSON.stringify(body)
  });
  if (!r.ok) {
    const t = await r.text().catch(() => "");
    console.warn(`[sim] ingest failed ${r.status} ${v.sensorId}: ${t}`);
  }
}

async function main() {
  console.log(`[sim] connecting to ${API}`);
  let sensors: VirtualSensor[];
  for (;;) {
    try {
      sensors = await fetchSensors();
      break;
    } catch (e) {
      console.warn(`[sim] waiting for API: ${(e as Error).message}`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  console.log(
    `[sim] streaming ${sensors.length} virtual sensors every ${INTERVAL}ms`
  );

  setInterval(() => {
    for (const v of sensors) {
      tick(v);
      postReading(v).catch((err) =>
        console.warn(`[sim] post error ${v.sensorId}:`, (err as Error).message)
      );
    }
  }, INTERVAL);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
