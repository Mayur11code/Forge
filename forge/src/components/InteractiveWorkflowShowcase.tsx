"use client";

import React, { useState, useEffect, useRef } from "react";
import { Play, RotateCcw, AlertTriangle, CheckCircle2 } from "lucide-react";
import { DagExecutionView } from "./DagExecutionView";

interface NodeData {
  id: string;
  kind: "trigger" | "action";
  label: string;
  typeBadge: string;
  description: string;
  status: "idle" | "running" | "success" | "error" | "compensating" | "compensated";
  durationMs?: number;
  isolation: string;
  payload: Record<string, unknown>;
  output?: Record<string, unknown>;
}

const INITIAL_NODES: NodeData[] = [
  {
    id: "node_trg",
    kind: "trigger",
    label: "CDC Outbox Event",
    typeBadge: "orders.created",
    description: "Postgres logical replication stream",
    status: "idle",
    isolation: "SERIALIZABLE",
    payload: {
      orderId: "ord_99014",
      tenantId: "tenant_acme",
      amountCents: 18450,
      currency: "USD",
      timestamp: 1732733912000,
    },
    output: {
      orderId: "ord_99014",
      userEmail: "ops@acmeworks.internal",
    },
  },
  {
    id: "node_act_1",
    kind: "action",
    label: "Fraud Scoring Mutex",
    typeBadge: "risk_engine.evaluate",
    description: "Distributed lock with risk evaluation",
    status: "idle",
    isolation: "PESSIMISTIC_READ",
    payload: {
      riskThreshold: 0.85,
      ipScore: 0.04,
      velocityCheck: "PASS",
    },
    output: {
      riskScore: 0.08,
      decision: "ALLOW",
    },
  },
  {
    id: "node_act_2",
    kind: "action",
    label: "Stripe Atomic Hold",
    typeBadge: "payment.authorize",
    description: "Two-phase commit payment authorization",
    status: "idle",
    isolation: "READ_COMMITTED",
    payload: {
      idempotencyKey: "idem_8f7b3c0e",
      captureMethod: "MANUAL",
      amountCents: 18450,
    },
    output: {
      chargeId: "ch_3Pz5G42eZvKYlo2C",
      authStatus: "HOLD_PLACED",
    },
  },
  {
    id: "node_act_3",
    kind: "action",
    label: "Postgres Inventory Lock",
    typeBadge: "inventory.reserve",
    description: "Row-level lock on SKU inventory",
    status: "idle",
    isolation: "REPEATABLE_READ",
    payload: {
      sku: "SKU_FORGE_BLADE_01",
      quantity: 1,
      lockType: "FOR_UPDATE",
    },
    output: {
      reservedStockId: "res_31104",
      warehouseZone: "US-EAST-RACK-4",
    },
  },
  {
    id: "node_act_4",
    kind: "action",
    label: "Dispatch Webhook",
    typeBadge: "shipping.dispatch",
    description: "Signed HMAC-SHA256 event emitter",
    status: "idle",
    isolation: "AT_LEAST_ONCE",
    payload: {
      channel: "wbh_fulfill_44",
      signatureAlg: "hmac-sha256",
      maxRetries: 3,
    },
    output: {
      dispatchId: "dsp_89412",
      deliveredAt: "2026-11-27T14:32:01Z",
    },
  },
];

interface InteractiveWorkflowShowcaseProps {
  onInspectRollbackFault?: () => void;
}

export function InteractiveWorkflowShowcase({
  onInspectRollbackFault,
}: InteractiveWorkflowShowcaseProps = {}) {
  const [nodes, setNodes] = useState<NodeData[]>(INITIAL_NODES);
  const [selectedNodeId, setSelectedNodeId] = useState<string>("node_trg");
  const [isSimulating, setIsSimulating] = useState(false);
  const [simMode, setSimMode] = useState<"none" | "success" | "rollback">("none");
  const [activeStepIndex, setActiveStepIndex] = useState<number>(-1);
  const [logMessages, setLogMessages] = useState<string[]>([
    "DAG loaded: 5 nodes, 4 deterministic causal dependencies.",
    "Ready for simulation execution or atomic saga compensation.",
  ]);

  const simulationTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Clear timers on unmount
  useEffect(() => {
    return () => {
      if (simulationTimerRef.current) clearTimeout(simulationTimerRef.current);
    };
  }, []);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || nodes[0];
  const isRollbackFaultInspected =
    selectedNode.id === "node_act_3" &&
    simMode === "rollback" &&
    selectedNode.status === "error";

  useEffect(() => {
    if (isRollbackFaultInspected) {
      onInspectRollbackFault?.();
    }
  }, [isRollbackFaultInspected, onInspectRollbackFault]);

  const appendLog = (msg: string) => {
    setLogMessages((prev) => [msg, ...prev.slice(0, 19)]);
  };

  const handleReset = () => {
    if (simulationTimerRef.current) clearTimeout(simulationTimerRef.current);
    setIsSimulating(false);
    setSimMode("none");
    setActiveStepIndex(-1);
    setNodes(INITIAL_NODES);
    appendLog("Canvas state reset to idle baseline.");
  };

  const runSimulation = () => {
    if (isSimulating) return;
    handleReset();
    setIsSimulating(true);
    setSimMode("success");
    appendLog("Initiating topological execution sequence [mode: FORWARD_EXECUTION]...");

    const delays = [450, 600, 750, 500, 650];
    const executionDurations = [14, 48, 112, 38, 22];

    const runStep = (idx: number) => {
      if (idx >= nodes.length) {
        setIsSimulating(false);
        setActiveStepIndex(-1);
        appendLog("✓ DAG execution completed successfully. All invariants preserved (234ms total).");
        return;
      }

      setActiveStepIndex(idx);
      const targetNode = nodes[idx];

      // Mark running
      setNodes((prev) =>
        prev.map((n, i) => (i === idx ? { ...n, status: "running" } : n))
      );
      appendLog(`→ [STEP ${idx + 1}/${nodes.length}] Executing ${targetNode.label} (${targetNode.typeBadge})...`);

      simulationTimerRef.current = setTimeout(() => {
        // Mark success
        setNodes((prev) =>
          prev.map((n, i) =>
            i === idx ? { ...n, status: "success", durationMs: executionDurations[idx] } : n
          )
        );
        appendLog(`✓ Node ${targetNode.label} completed in ${executionDurations[idx]}ms.`);

        simulationTimerRef.current = setTimeout(() => {
          runStep(idx + 1);
        }, 150);
      }, delays[idx]);
    };

    simulationTimerRef.current = setTimeout(() => {
      runStep(0);
    }, 200);
  };

  const runSagaRollback = () => {
    if (isSimulating) return;
    handleReset();
    setIsSimulating(true);
    setSimMode("rollback");
    appendLog("Initiating failure simulation with atomic Saga compensation...");

    // Step 0: Trigger
    setActiveStepIndex(0);
    setNodes((prev) =>
      prev.map((n, i) => (i === 0 ? { ...n, status: "running" } : n))
    );

    simulationTimerRef.current = setTimeout(() => {
      setNodes((prev) =>
        prev.map((n, i) => (i === 0 ? { ...n, status: "success", durationMs: 12 } : n))
      );
      appendLog("✓ Step 1 Trigger verified.");

      // Step 1: Fraud Check
      setActiveStepIndex(1);
      setNodes((prev) =>
        prev.map((n, i) => (i === 1 ? { ...n, status: "running" } : n))
      );

      simulationTimerRef.current = setTimeout(() => {
        setNodes((prev) =>
          prev.map((n, i) => (i === 1 ? { ...n, status: "success", durationMs: 42 } : n))
        );
        appendLog("✓ Step 2 Fraud Scoring passed.");

        // Step 2: Stripe Hold
        setActiveStepIndex(2);
        setNodes((prev) =>
          prev.map((n, i) => (i === 2 ? { ...n, status: "running" } : n))
        );

        simulationTimerRef.current = setTimeout(() => {
          setNodes((prev) =>
            prev.map((n, i) => (i === 2 ? { ...n, status: "success", durationMs: 105 } : n))
          );
          appendLog("✓ Step 3 Stripe hold authorized ($184.50).");

          // Step 3: Inventory Lock Fails!
          setActiveStepIndex(3);
          setNodes((prev) =>
            prev.map((n, i) => (i === 3 ? { ...n, status: "running" } : n))
          );

          simulationTimerRef.current = setTimeout(() => {
            setNodes((prev) =>
              prev.map((n, i) => (i === 3 ? { ...n, status: "error" } : n))
            );
            appendLog("✖ Step 4 FAILED: Inventory allocation conflict: SKU_FORGE_BLADE_01 locked by foreign tenant.");
            appendLog("⚡ ENGAGING REVERSE SAGA COMPENSATION CASCADE...");

            // Reverse Step A: Reverse energy travels along segment 2 from Node 3 to Node 2
            setActiveStepIndex(2);
            simulationTimerRef.current = setTimeout(() => {
              setNodes((prev) =>
                prev.map((n, i) => (i === 2 ? { ...n, status: "compensating" } : n))
              );
              appendLog("↩ Compensating Step 3: Voiding Stripe authorization hold ch_3Pz5G42eZvKYlo2C...");

              simulationTimerRef.current = setTimeout(() => {
                setNodes((prev) =>
                  prev.map((n, i) =>
                    i === 2
                      ? {
                          ...n,
                          status: "compensated",
                          description: "Hold released via reverse saga",
                        }
                      : n
                  )
                );
                appendLog("✓ Stripe hold successfully voided. Zero orphaned charges.");

                // Reverse Step B: Reverse energy travels along segment 1 from Node 2 to Node 1
                setActiveStepIndex(1);
                simulationTimerRef.current = setTimeout(() => {
                  setNodes((prev) =>
                    prev.map((n, i) => (i === 1 ? { ...n, status: "compensating" } : n))
                  );
                  appendLog("↩ Compensating Step 2: Releasing fraud scoring mutex lock...");

                  simulationTimerRef.current = setTimeout(() => {
                    setNodes((prev) =>
                      prev.map((n, i) =>
                        i === 1
                          ? {
                              ...n,
                              status: "compensated",
                              description: "Mutex cleanly released",
                            }
                          : n
                      )
                    );
                    appendLog("✓ Mutex released. Distributed lock cleanly rolled back.");

                    // Reverse Step C: Reverse energy travels along segment 0 back to Trigger
                    setActiveStepIndex(0);
                    simulationTimerRef.current = setTimeout(() => {
                      setNodes((prev) =>
                        prev.map((n, i) => (i === 0 ? { ...n, status: "compensating" } : n))
                      );
                      appendLog("↩ Compensating Step 1: Aborting CDC outbox trigger & dead-lettering...");

                      simulationTimerRef.current = setTimeout(() => {
                        setNodes((prev) =>
                          prev.map((n, i) =>
                            i === 0
                              ? {
                                  ...n,
                                  status: "compensated",
                                  description: "Transaction aborted & dead-lettered",
                                }
                              : n
                          )
                        );
                        appendLog("✓ Reverse saga rollback complete: All causal side-effects compensated (100% invariant guarantee).");
                        setIsSimulating(false);
                        setActiveStepIndex(-1);
                      }, 750);
                    }, 700);
                  }, 850);
                }, 800);
              }, 900);
            }, 800);
          }, 850);
        }, 800);
      }, 700);
    }, 500);
  };

  return (
    <div className="w-full bg-[#07070a] border border-white/[0.08] shadow-[0_20px_50px_rgba(0,0,0,0.8)] overflow-hidden">
      {/* Top Header Bar */}
      <div className="flex flex-wrap items-center justify-between border-b border-white/[0.08] px-4 py-3 bg-zinc-950/80 gap-3">
        <div className="flex items-center gap-3">
          <div className="w-2.5 h-2.5 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.7)]" />
          <span className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-200">
            Interactive DAG Simulation Engine
          </span>
          <span className="hidden sm:inline-block font-mono text-[11px] text-zinc-500 border-l border-white/[0.08] pl-3">
            Deterministic Saga Execution · 100% Invariant Guarantee
          </span>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={runSimulation}
            disabled={isSimulating}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-white/[0.15] bg-zinc-900 hover:bg-zinc-800 text-zinc-100 hover:text-white font-mono text-xs font-medium tracking-wider transition-all disabled:opacity-40"
            title="Execute pipeline in forward direction"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Simulate DAG</span>
          </button>

          <button
            onClick={runSagaRollback}
            disabled={isSimulating}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 font-mono text-xs font-medium tracking-wider transition-all disabled:opacity-40"
            title="Trigger deliberate failure to demonstrate atomic compensation"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Simulate Saga Rollback</span>
          </button>

          <button
            onClick={handleReset}
            disabled={isSimulating}
            className="flex items-center gap-1 px-2.5 py-1.5 border border-white/[0.08] bg-zinc-950 text-zinc-400 hover:text-zinc-200 font-mono text-xs transition-all disabled:opacity-40"
            title="Reset DAG canvas"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Interactive Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[460px]">
        {/* Left 8 Cols: 2D Circular DAG Executing Viewport */}
        <div className="lg:col-span-8 relative flex flex-col justify-between overflow-hidden bg-[#07070a]/95 select-none">
          <DagExecutionView
            nodes={nodes}
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
            isSimulating={isSimulating}
            simMode={simMode}
            activeStepIndex={activeStepIndex}
          />
        </div>

        {/* Right 4 Cols: Live Inspector & State Audit Console */}
        <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-white/[0.08] bg-zinc-950/90 flex flex-col justify-between">
          {/* Top: Node Property Inspector */}
          <div className="p-4 border-b border-white/[0.08]">
            <div className="flex items-center justify-between text-xs font-mono text-zinc-500 mb-2.5">
              <span>NODE INSPECTOR</span>
              <span className="text-zinc-400 font-semibold">{selectedNode.id}</span>
            </div>

            <div className="space-y-3 font-mono text-xs">
              <div className="bg-[#0c0c10] border border-white/[0.08] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-500">Operation:</span>
                  <span className="text-zinc-200 font-semibold">{selectedNode.label}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-500">Isolation Level:</span>
                  <span className="text-zinc-300">{selectedNode.isolation}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-500">State Transition:</span>
                  <span
                    className={
                      selectedNode.status === "success"
                        ? "text-zinc-100 font-bold"
                        : selectedNode.status === "error"
                        ? "text-rose-400 font-bold"
                        : selectedNode.status === "compensating" || selectedNode.status === "compensated"
                        ? "text-amber-300 font-bold"
                        : selectedNode.status === "running"
                        ? "text-sky-300 font-bold"
                        : "text-zinc-400"
                    }
                  >
                    {selectedNode.status.toUpperCase()}
                  </span>
                </div>
              </div>

              {isRollbackFaultInspected && (
                <div className="p-2.5 border border-amber-200/20 bg-amber-300/[0.04] text-[10px] font-mono text-amber-200/90 leading-relaxed">
                  {"// margin note: transactions compensate cleanly. people just learn what to carry."}
                </div>
              )}

              {/* JSON Payload Inspection */}
              <div>
                <span className="text-[10px] text-zinc-500 uppercase tracking-wider block mb-1">
                  Input Contract (Immutable Payload)
                </span>
                <pre className="p-2.5 bg-black/60 border border-white/[0.06] text-[11px] text-zinc-300 font-mono overflow-x-auto max-h-36 select-all">
                  {JSON.stringify(selectedNode.payload, null, 2)}
                </pre>
              </div>

              {selectedNode.output && (
                <div>
                  <span className="text-[10px] text-zinc-500 uppercase tracking-wider block mb-1">
                    Output Verification Artifact
                  </span>
                  <pre className="p-2.5 bg-black/60 border border-white/[0.06] text-[11px] text-zinc-300 font-mono overflow-x-auto max-h-28 select-all">
                    {JSON.stringify(selectedNode.output, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>

          {/* Bottom: Deterministic Telemetry Stream */}
          <div className="p-4 bg-black/40">
            <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500 mb-2">
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-white/70" />
                EXECUTION TELEMETRY
              </span>
              <span>{logMessages.length} entries</span>
            </div>
            <div className="font-mono text-[10px] text-zinc-400 space-y-1 max-h-32 overflow-y-auto pr-1">
              {logMessages.map((msg, i) => (
                <div
                  key={i}
                  className={`leading-tight ${
                    msg.includes("✓")
                      ? "text-zinc-200"
                      : msg.includes("✖")
                      ? "text-red-400"
                      : msg.includes("⚡") || msg.includes("↩")
                      ? "text-amber-300"
                      : "text-zinc-500"
                  }`}
                >
                  {msg}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default InteractiveWorkflowShowcase;
