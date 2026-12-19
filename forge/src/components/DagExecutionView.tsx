"use client";

import React from "react";

export interface DagNodeViewData {
  id: string;
  kind: "trigger" | "action";
  label: string;
  typeBadge: string;
  description: string;
  status: "idle" | "running" | "success" | "error" | "compensating" | "compensated";
  durationMs?: number;
  isolation: string;
}

interface DagExecutionViewProps {
  nodes: DagNodeViewData[];
  selectedNodeId: string;
  onSelectNode: (id: string) => void;
  isSimulating: boolean;
  simMode: "none" | "success" | "rollback";
  activeStepIndex: number;
}

interface NodeCoord {
  x: number;
  y: number;
  labelPlacement: "top" | "bottom";
}

const NODE_COORDS: NodeCoord[] = [
  { x: 96, y: 215, labelPlacement: "bottom" },
  { x: 248, y: 145, labelPlacement: "top" },
  { x: 400, y: 225, labelPlacement: "bottom" },
  { x: 552, y: 145, labelPlacement: "top" },
  { x: 704, y: 215, labelPlacement: "bottom" },
];

const STATUS_STYLES: Record<
  DagNodeViewData["status"],
  {
    stroke: string;
    fill: string;
    glow: string;
    badgeText: string;
    rippleColor: string;
    glyph: string;
  }
> = {
  idle: {
    stroke: "rgba(255,255,255,0.16)",
    fill: "#0b0c10",
    glow: "rgba(255,255,255,0.04)",
    badgeText: "#a1a1aa",
    rippleColor: "#71717a",
    glyph: "",
  },
  running: {
    stroke: "#7dd3fc",
    fill: "#0a1622",
    glow: "rgba(125,211,252,0.24)",
    badgeText: "#bae6fd",
    rippleColor: "#7dd3fc",
    glyph: "•",
  },
  success: {
    stroke: "#e4e4e7",
    fill: "#13151c",
    glow: "rgba(228,228,231,0.14)",
    badgeText: "#e4e4e7",
    rippleColor: "#e4e4e7",
    glyph: "✓",
  },
  error: {
    stroke: "#fb7185",
    fill: "#220a12",
    glow: "rgba(251,113,133,0.24)",
    badgeText: "#fecdd3",
    rippleColor: "#fb7185",
    glyph: "!",
  },
  compensating: {
    stroke: "#fb7185",
    fill: "#220a12",
    glow: "rgba(251,113,133,0.28)",
    badgeText: "#fecdd3",
    rippleColor: "#fb7185",
    glyph: "↩",
  },
  compensated: {
    stroke: "#d97706",
    fill: "#161006",
    glow: "rgba(217,119,6,0.16)",
    badgeText: "#fcd34d",
    rippleColor: "#d97706",
    glyph: "↩",
  },
};

function buildBezierPath(from: NodeCoord, to: NodeCoord, reverse = false): string {
  const start = reverse ? to : from;
  const end = reverse ? from : to;
  const dx = (end.x - start.x) * 0.48;
  return `M ${start.x} ${start.y} C ${start.x + dx} ${start.y}, ${end.x - dx} ${end.y}, ${end.x} ${end.y}`;
}

export function DagExecutionView({
  nodes,
  selectedNodeId,
  onSelectNode,
  isSimulating,
  simMode,
  activeStepIndex,
}: DagExecutionViewProps) {
  const hasRollbackStarted =
    simMode === "rollback" &&
    nodes.some(
      (n) =>
        n.status === "error" ||
        n.status === "compensating" ||
        n.status === "compensated"
    );

  const statusPill = isSimulating
    ? hasRollbackStarted
      ? { label: "REVERSE SAGA", dot: "bg-rose-400 animate-ping", text: "text-rose-300" }
      : { label: "FORWARD COMMIT", dot: "bg-sky-300 animate-ping", text: "text-sky-200" }
    : { label: "STANDBY", dot: "bg-zinc-500", text: "text-zinc-400" };

  return (
    <div className="relative w-full h-full min-h-[460px] bg-[#06070a] overflow-hidden flex flex-col justify-between">
      {/* Soft Ambient Radial Spotlight (no grid) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_50%,rgba(125,211,252,0.045),transparent_72%)]"
      />

      {/* Top HUD Strip */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-3.5 pb-1 pointer-events-none">
        <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.18em] uppercase text-zinc-500">
          <span className="text-zinc-300 font-semibold">DAG TOPOLOGY</span>
          <span>{"//"}</span>
          <span>2D EXECUTION</span>
        </div>

        <div className="inline-flex items-center gap-2 px-2.5 py-1 border border-white/[0.08] bg-zinc-950/80 backdrop-blur-sm font-mono text-[10px] tracking-widest uppercase">
          <span className={`w-1.5 h-1.5 rounded-full ${statusPill.dot}`} />
          <span className={statusPill.text}>{statusPill.label}</span>
        </div>
      </div>

      {/* Main SVG DAG Canvas */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-2 py-2">
        <svg
          viewBox="0 0 800 410"
          className="w-full h-full max-h-[380px] select-none overflow-visible"
          role="img"
          aria-label="Interactive 2D DAG execution simulation graph"
        >
          <defs>
            <filter id="node-glow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            <marker
              id="arrow-idle"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="rgba(255,255,255,0.22)" />
            </marker>

            <marker
              id="arrow-success"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#d4d4d8" />
            </marker>

            <marker
              id="arrow-active"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#7dd3fc" />
            </marker>

            <marker
              id="arrow-rollback"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#fb7185" />
            </marker>
          </defs>

          {/* 1. Directed Edges */}
          {nodes.slice(0, -1).map((fromNode, idx) => {
            const toNode = nodes[idx + 1];
            const fromCoord = NODE_COORDS[idx];
            const toCoord = NODE_COORDS[idx + 1];
            if (!fromCoord || !toCoord || !toNode) return null;

            const forwardPath = buildBezierPath(fromCoord, toCoord, false);
            const reversePath = buildBezierPath(fromCoord, toCoord, true);

            const isForwardTraveling =
              isSimulating &&
              !hasRollbackStarted &&
              activeStepIndex === idx + 1;

            const isReverseTraveling =
              isSimulating &&
              hasRollbackStarted &&
              activeStepIndex === idx;

            const isCompensatedEdge =
              hasRollbackStarted &&
              (fromNode.status === "compensated" ||
                toNode.status === "compensated" ||
                fromNode.status === "compensating");

            const isErrorEdge = toNode.status === "error";

            const isCompletedEdge =
              !isCompensatedEdge &&
              !isErrorEdge &&
              (toNode.status === "success" || toNode.status === "running");

            let strokeColor = "rgba(255,255,255,0.13)";
            let strokeDasharray: string | undefined = "4 4";
            let markerId = "url(#arrow-idle)";

            if (isReverseTraveling) {
              strokeColor = "#fb7185";
              strokeDasharray = "5 4";
              markerId = "url(#arrow-rollback)";
            } else if (isCompensatedEdge) {
              strokeColor = "rgba(251,113,133,0.45)";
              strokeDasharray = "5 4";
              markerId = "url(#arrow-rollback)";
            } else if (isForwardTraveling) {
              strokeColor = "#7dd3fc";
              strokeDasharray = undefined;
              markerId = "url(#arrow-active)";
            } else if (isErrorEdge) {
              strokeColor = "rgba(251,113,133,0.6)";
              strokeDasharray = undefined;
              markerId = "url(#arrow-rollback)";
            } else if (isCompletedEdge) {
              strokeColor = "rgba(228,228,231,0.55)";
              strokeDasharray = undefined;
              markerId = "url(#arrow-success)";
            }

            // Compute midpoint for directional indicator
            const midX = (fromCoord.x + toCoord.x) / 2;
            const midY = (fromCoord.y + toCoord.y) / 2;

            return (
              <g key={`edge-${fromNode.id}-${toNode.id}`}>
                {/* Base structural rail */}
                <path
                  d={forwardPath}
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth={2}
                />

                {/* State-colored conduit */}
                <path
                  d={isReverseTraveling ? reversePath : forwardPath}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isForwardTraveling || isReverseTraveling ? 2.4 : 1.75}
                  strokeDasharray={strokeDasharray}
                  markerMid={markerId}
                  className="transition-colors duration-300"
                />

                {/* Midpoint subtle directional chevron */}
                <circle
                  cx={midX}
                  cy={midY}
                  r={2.2}
                  fill={strokeColor}
                  opacity={0.75}
                />

                {/* Traveling Energy Pulse (Forward) */}
                {isForwardTraveling && (
                  <g filter="url(#node-glow)">
                    <circle r={4.5} fill="#bae6fd">
                      <animateMotion dur="0.75s" repeatCount="indefinite" path={forwardPath} />
                    </circle>
                    <circle r={9} fill="#7dd3fc" opacity={0.25}>
                      <animateMotion dur="0.75s" repeatCount="indefinite" path={forwardPath} />
                    </circle>
                  </g>
                )}

                {/* Traveling Compensation Pulse (Reverse) */}
                {isReverseTraveling && (
                  <g filter="url(#node-glow)">
                    <circle r={4.5} fill="#fda4af">
                      <animateMotion dur="0.75s" repeatCount="indefinite" path={reversePath} />
                    </circle>
                    <circle r={9} fill="#fb7185" opacity={0.28}>
                      <animateMotion dur="0.75s" repeatCount="indefinite" path={reversePath} />
                    </circle>
                  </g>
                )}
              </g>
            );
          })}

          {/* 2. Circular Graph Nodes with Active Ripples */}
          {nodes.map((node, idx) => {
            const coord = NODE_COORDS[idx];
            if (!coord) return null;

            const style = STATUS_STYLES[node.status];
            const isSelected = selectedNodeId === node.id;
            const isActiveRipple =
              node.status === "running" || node.status === "compensating";
            const isErrorRipple = node.status === "error";

            const labelY = coord.labelPlacement === "top" ? coord.y - 76 : coord.y + 58;
            const badgeY = labelY + 15;
            const metaY = badgeY + 14;

            return (
              <g
                key={node.id}
                transform={`translate(${coord.x}, ${coord.y})`}
                role="button"
                tabIndex={0}
                aria-label={`${node.label} (${node.status})`}
                onClick={() => onSelectNode(node.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectNode(node.id);
                  }
                }}
                className="cursor-pointer focus:outline-none group"
              >
                {/* Hit area */}
                <circle r={52} fill="transparent" />

                {/* Active Concentric Ripples (running / compensating) */}
                {isActiveRipple && (
                  <g>
                    {[0, 0.55, 1.1].map((delay) => (
                      <circle
                        key={delay}
                        r={33}
                        fill="none"
                        stroke={style.rippleColor}
                        strokeWidth={1.6}
                      >
                        <animate
                          attributeName="r"
                          from="33"
                          to="74"
                          dur="1.65s"
                          begin={`${delay}s`}
                          repeatCount="indefinite"
                        />
                        <animate
                          attributeName="opacity"
                          from="0.75"
                          to="0"
                          dur="1.65s"
                          begin={`${delay}s`}
                          repeatCount="indefinite"
                        />
                      </circle>
                    ))}

                    {/* Rotating orbital telemetry ring */}
                    <circle
                      r={41}
                      fill="none"
                      stroke={style.rippleColor}
                      strokeWidth={1.25}
                      strokeDasharray="8 6"
                      opacity={0.8}
                    >
                      <animateTransform
                        attributeName="transform"
                        type="rotate"
                        from={node.status === "compensating" ? "360 0 0" : "0 0 0"}
                        to={node.status === "compensating" ? "0 0 0" : "360 0 0"}
                        dur="3s"
                        repeatCount="indefinite"
                      />
                    </circle>
                  </g>
                )}

                {/* Fault pulse on error */}
                {isErrorRipple && (
                  <circle r={40} fill="none" stroke="#fb7185" strokeWidth={1.5} opacity={0.7}>
                    <animate
                      attributeName="r"
                      values="35;50;35"
                      dur="1.4s"
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      values="0.8;0.15;0.8"
                      dur="1.4s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}

                {/* Selection ring */}
                {isSelected && (
                  <circle
                    r={43}
                    fill="none"
                    stroke="rgba(255,255,255,0.5)"
                    strokeWidth={1.2}
                    strokeDasharray="3 3"
                  />
                )}

                {/* Ambient core halo */}
                <circle r={37} fill={style.glow} className="transition-all duration-300" />

                {/* Main circular node body */}
                <circle
                  r={33}
                  fill={style.fill}
                  stroke={style.stroke}
                  strokeWidth={isSelected ? 2.2 : 1.75}
                  className="transition-all duration-300 group-hover:stroke-white"
                />

                {/* Inner subtle hairline ring */}
                <circle
                  r={27}
                  fill="none"
                  stroke="rgba(255,255,255,0.07)"
                  strokeWidth={1}
                />

                {/* Step index inside circle */}
                <text
                  y={node.status === "idle" ? 4 : -1}
                  textAnchor="middle"
                  className="font-mono text-[12px] font-semibold fill-zinc-100 pointer-events-none"
                >
                  {String(idx + 1).padStart(2, "0")}
                </text>

                {/* Status micro-glyph inside circle when non-idle */}
                {node.status !== "idle" && (
                  <text
                    y={13}
                    textAnchor="middle"
                    fill={style.badgeText}
                    className="font-mono text-[10px] font-bold pointer-events-none"
                  >
                    {style.glyph}
                  </text>
                )}

                {/* Clear Node Labels (never overlapping) */}
                <g transform={`translate(0, ${labelY - coord.y})`} className="pointer-events-none">
                  <text
                    textAnchor="middle"
                    className="font-sans text-[12px] font-medium fill-zinc-100"
                  >
                    {node.label}
                  </text>
                  <text
                    y={badgeY - labelY}
                    textAnchor="middle"
                    fill={node.status === "idle" ? "#71717a" : style.badgeText}
                    className="font-mono text-[10px] tracking-wide"
                  >
                    {node.typeBadge}
                  </text>
                  {(node.durationMs !== undefined || node.status !== "idle") && (
                    <text
                      y={metaY - labelY}
                      textAnchor="middle"
                      fill={style.badgeText}
                      className="font-mono text-[9.5px] uppercase tracking-wider opacity-90"
                    >
                      {node.durationMs !== undefined
                        ? `${node.status} · ${node.durationMs}ms`
                        : node.status}
                    </text>
                  )}
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Bottom Legend & Hint */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-white/[0.06] bg-zinc-950/60 font-mono text-[10px] text-zinc-500">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full border border-zinc-500 bg-zinc-900" />
            <span>IDLE</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-sky-200">
            <span className="w-2 h-2 rounded-full bg-sky-300" />
            <span>ACTIVE</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-zinc-200">
            <span className="w-2 h-2 rounded-full bg-zinc-200" />
            <span>COMMITTED</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-200">
            <span className="w-2 h-2 rounded-full bg-rose-400" />
            <span>FAULT</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-200">
            <span className="w-2 h-2 rounded-full bg-amber-300" />
            <span>COMPENSATED</span>
          </span>
        </div>

        <span className="text-zinc-500">Click any node to inspect state</span>
      </div>
    </div>
  );
}
