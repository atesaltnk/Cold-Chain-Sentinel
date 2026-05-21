"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import type { Reading } from "@/lib/types";

interface Props {
  readings: Reading[];
  min: number;
  max: number;
  height?: number;
}

export function TempChart({ readings, min, max, height = 220 }: Props) {
  const data = readings.map((r) => ({
    t: new Date(r.recorded_at).getTime(),
    temp: r.temp_c
  }));

  const ymin = Math.min(min - 4, ...data.map((d) => d.temp));
  const ymax = Math.max(max + 4, ...data.map((d) => d.temp));

  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
          <defs>
            <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.5} />
              <stop offset="100%" stopColor="#22d3ee" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#1a2230" />
          <XAxis
            dataKey="t"
            type="number"
            domain={["dataMin", "dataMax"]}
            tickFormatter={(v) =>
              new Date(v).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit"
              })
            }
            stroke="#475569"
            fontSize={11}
          />
          <YAxis
            stroke="#475569"
            fontSize={11}
            domain={[ymin, ymax]}
            tickFormatter={(v) => `${v}°`}
          />
          <ReferenceArea y1={min} y2={max} fill="#34d399" fillOpacity={0.08} />
          <Tooltip
            contentStyle={{
              background: "#0b0f17",
              border: "1px solid #1a2230",
              borderRadius: 8,
              fontSize: 12
            }}
            labelFormatter={(v) => new Date(v as number).toLocaleString()}
            formatter={(v: number) => [`${v.toFixed(2)} °C`, "Temp"]}
          />
          <Area
            type="monotone"
            dataKey="temp"
            stroke="#22d3ee"
            strokeWidth={2}
            fill="url(#g)"
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
