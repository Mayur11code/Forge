"use client";

import React from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";

interface PriorityDataPoint {
  name: string;
  value: number;
  priorityKey: "LOW" | "MEDIUM" | "HIGH";
}

interface Props {
  data: PriorityDataPoint[];
}

const TONES = {
  LOW: {
    bar: "#71717a",
    indicator: "#a1a1aa",
  },
  MEDIUM: {
    bar: "#d97706",
    indicator: "#f59e0b",
  },
  HIGH: {
    bar: "#e11d48",
    indicator: "#fb7185",
  },
};

interface TooltipPayloadItem {
  value?: number;
  payload?: PriorityDataPoint;
}

function CustomTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
}) {
  if (active && payload && payload.length) {
    const item = payload[0];
    const val = item.value ?? 0;
    const key = item.payload?.priorityKey ?? "LOW";
    const tone = TONES[key];

    return (
      <div className="border border-white/10 bg-[#141419]/95 p-2.5 shadow-xl backdrop-blur-md">
        <div className="flex items-center gap-2 mb-1">
          <span
            className="w-1.5 h-1.5"
            style={{ backgroundColor: tone.indicator }}
          />
          <span className="text-xs font-mono uppercase text-zinc-300">
            {label} Priority
          </span>
        </div>
        <div className="text-sm font-semibold font-mono text-white pl-3.5">
          {val} {val === 1 ? "task" : "tasks"}
        </div>
      </div>
    );
  }
  return null;
}

export default function PriorityChart({ data }: Props) {
  const maxValue = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className="w-full h-52 select-none">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
        >
          <XAxis
            dataKey="name"
            axisLine={{ stroke: "rgba(255, 255, 255, 0.08)" }}
            tickLine={false}
            tick={{
              fill: "#a1a1aa",
              fontSize: 11,
              fontFamily: "inherit",
            }}
          />

          <YAxis
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
            domain={[0, Math.ceil(maxValue * 1.25)]}
            tick={{
              fill: "#71717a",
              fontSize: 11,
              fontFamily: "inherit",
            }}
          />

          <Tooltip
            cursor={{ fill: "rgba(255, 255, 255, 0.03)" }}
            content={<CustomTooltip />}
          />

          <Bar
            dataKey="value"
            radius={[0, 0, 0, 0]}
            maxBarSize={44}
          >
            {data.map((entry, index) => {
              const tone = TONES[entry.priorityKey];
              return (
                <Cell
                  key={`cell-${index}`}
                  fill={tone.bar}
                />
              );
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
