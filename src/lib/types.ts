export type ShipmentStatus = "planned" | "in_transit" | "delivered" | "cancelled";

export type CargoProfile = "frozen" | "chilled" | "ambient" | "pharma";

export interface Shipment {
  id: string;
  reference: string;
  carrier: string;
  origin: string;
  destination: string;
  cargo_profile: CargoProfile;
  min_temp_c: number;
  max_temp_c: number;
  status: ShipmentStatus;
  created_at: string;
  departed_at: string | null;
  delivered_at: string | null;
}

export interface Sensor {
  id: string;
  shipment_id: string;
  label: string;
  battery_pct: number;
  last_seen_at: string | null;
}

export interface Reading {
  id: number;
  sensor_id: string;
  shipment_id: string;
  temp_c: number;
  humidity_pct: number | null;
  lat: number | null;
  lon: number | null;
  recorded_at: string;
}

export type AlertSeverity = "info" | "warning" | "critical";
export type AlertKind =
  | "temp_high"
  | "temp_low"
  | "temp_spike"
  | "battery_low"
  | "sensor_offline"
  | "geofence";

export interface Alert {
  id: number;
  shipment_id: string;
  sensor_id: string | null;
  kind: AlertKind;
  severity: AlertSeverity;
  message: string;
  value: number | null;
  threshold: number | null;
  acknowledged: 0 | 1;
  created_at: string;
}

export interface IngestPayload {
  sensor_id: string;
  shipment_id: string;
  temp_c: number;
  humidity_pct?: number;
  battery_pct?: number;
  lat?: number;
  lon?: number;
  recorded_at?: string;
}

export interface RiskScore {
  shipment_id: string;
  score: number; // 0..100
  band: "ok" | "watch" | "at_risk" | "critical";
  factors: string[];
}

export interface StreamEvent {
  type: "reading" | "alert" | "shipment";
  data: Reading | Alert | Shipment;
}
