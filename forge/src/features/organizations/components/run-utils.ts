// src/features/organizations/components/run-utils.ts
/**
 * Shared utility functions for workflow run presentation (isomorphic: server and client safe).
 */

export function extractTriggerSource(run: {
  triggerDispatch?: { domainEvent?: { eventType?: string } } | null;
  definitionSnapshot?: unknown;
  context?: unknown;
  workflow?: { id?: string; name?: string; eventId?: string | null } | null;
}): { label: string; type: "manual" | "event" | "cron" } {
  if (run.triggerDispatch?.domainEvent?.eventType) {
    return { label: run.triggerDispatch.domainEvent.eventType, type: "event" };
  }
  const ctx = (run.context as Record<string, unknown>) ?? {};
  const trigger = ctx.trigger as { eventId?: string; type?: string } | undefined;
  if (trigger?.eventId) {
    return { label: trigger.eventId, type: "event" };
  }
  if (trigger?.type === "cron") {
    return { label: "Cron Schedule", type: "cron" };
  }
  if (run.workflow?.eventId) {
    return { label: run.workflow.eventId, type: "event" };
  }
  if (run.definitionSnapshot) {
    const snap = run.definitionSnapshot as Record<string, unknown>;
    const def = (snap.definition as Record<string, unknown>) ?? {};
    const nodes = (def.nodes || def.uiNodes) as Array<{ type?: string; data?: { triggerType?: string } }> | undefined;
    const triggerNode = nodes?.find((n) => n.type === "trigger");
    if (triggerNode?.data?.triggerType) {
      return { label: triggerNode.data.triggerType, type: "event" };
    }
  }
  return { label: "Manual", type: "manual" };
}

export function formatDuration(durationMs?: number | null): string {
  if (durationMs === null || durationMs === undefined || durationMs < 0) {
    return "—";
  }
  if (durationMs < 1000) {
    return `${durationMs}ms`;
  }
  const totalSeconds = Math.floor(durationMs / 1000);
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = totalSeconds % 60;
  if (minutes < 60) {
    return remainingSeconds > 0 ? `${minutes}m ${remainingSeconds}s` : `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  return remMinutes > 0 ? `${hours}h ${remMinutes}m` : `${hours}h`;
}
