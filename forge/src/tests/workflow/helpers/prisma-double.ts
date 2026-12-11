// src/tests/workflow/helpers/prisma-double.ts
//
// In-memory prisma double for the workflow engine.
//
// It lives in its own module because jest hoists `jest.mock` above the imports,
// so a factory cannot close over a `const` declared in the test file. The
// factory `require`s this module instead, which resolves to the same instance
// the test imports.
//
// Three things are modelled deliberately rather than stubbed permissively,
// because all three are the properties the workflow regression tests exist to prove:
//
//   1. `StepRun`'s `@@unique([runId, stepId])`. The evaluator relies on P2002 to
//      neutralise a duplicate step creation, and the wrapper relies on the same
//      constraint surviving a crash. A double that let duplicates through would
//      make the ghost-worker guard pass for the wrong reason.
//   2. Every `updateMany` compare-and-set. `wrapper.ts` claims a step by
//      `where: { id, status }`; if the double ignored the status predicate the
//      idempotency test would pass because the update happened, not because the
//      claim was exclusive.
//   3. The `orgId` filter on a workflow write. The whole point of the update-scope
//      test is that the tenant constraint rides in the write predicate, so a
//      double that dropped it would return `count: 1` for a foreign row and fail
//      loudly - which is the correct outcome. A double that ignored the predicate
//      while the test forced `count: 0` would prove nothing at all.

import { computeWorkflowDefinitionHash } from "@/lib/workflow/validation/canonical-hash";
import type { WorkflowExecutionSnapshot } from "@/lib/workflow-types/snapshot";

type Row = Record<string, unknown>;

/**
 * The shapes a caller can use to ask for a step run's run relation.
 *
 * Three of them exist in the codebase and they mean the same thing:
 *
 *   `{ run: true }`                            - wrapper.ts
 *   `{ run: { workflow: true } }`              - legacy flat form
 *   `{ run: { include: { workflow: true } } }` - the worker route
 *
 * The route's form is the one Prisma actually documents, and it is the shape
 * `handleExecuteWorkflowNode` uses. An earlier version of this double only
 * understood the flat form, so the route's read returned a run with no
 * `workflow` on it, the route threw on `stepRun.run.workflow.definition`, and
 * it answered 500 — a harness gap that looked exactly like a broken engine.
 */
type RunInclude =
  | boolean
  | { workflow?: boolean; include?: { workflow?: boolean }; select?: { workflow?: boolean } }
  | undefined;

function ensureTestRunSnapshot(run: Row | null | undefined) {
  if (!run) return;
  if (run.definitionSnapshot === undefined && run.isLegacyRunWithoutSnapshot !== true) {
    const wf = store.workflows.find((w) => w.id === run.workflowId);
    if (wf && wf.definition) {
      const def = wf.definition as Record<string, unknown>;
      const manifest: Array<{ stepId: string; actionId: string; actionVersion: string }> = [];
      const steps = def?.steps as Record<string, { action?: string }> | undefined;
      if (steps && Object.keys(steps).length > 0) {
        for (const [stepId, step] of Object.entries(steps)) {
          manifest.push({
            stepId,
            actionId: step.action || "task.create",
            actionVersion: "1.0.0",
          });
        }
      } else {
        const runSteps = store.stepRuns.filter((s) => s.runId === run.id);
        for (const s of runSteps) {
          manifest.push({
            stepId: (s.stepId as string) || "step_1",
            actionId: "task.create",
            actionVersion: "1.0.0",
          });
        }
      }
      const snapshot: WorkflowExecutionSnapshot = {
        snapshotSchemaVersion: 1,
        workflowId: (wf.id as string) || "test_wf",
        workflowName: (wf.name as string) || "Test Workflow",
        definition: def as unknown as WorkflowExecutionSnapshot["definition"],
        actionManifest: manifest,
        createdAt: new Date().toISOString(),
      };
      run.definitionSnapshot = snapshot;
      run.definitionHash = computeWorkflowDefinitionHash(snapshot);
    }
  }
}

function attachRun(result: Row, include: Row | undefined) {
  if (!include?.run) return;

  const runInclude = include.run as RunInclude;
  const row = store.stepRuns.find((s) => s.id === result.id);
  const run = row
    ? (store.runs.find((r) => r.id === row.runId) ?? null)
    : null;

  ensureTestRunSnapshot(run);

  const nested: Row = run ? { ...run } : {};

  const wantsWorkflow =
    runInclude === true ||
    (typeof runInclude === "object" &&
      runInclude !== null &&
      (Boolean(runInclude.workflow) ||
        Boolean(runInclude.include?.workflow) ||
        Boolean(runInclude.select?.workflow)));

  if (wantsWorkflow) {
    nested.workflow = run
      ? (store.workflows.find((w) => w.id === run.workflowId) ?? null)
      : null;
  }

  result.run = nested;
}

export const store = {
  workflows: [] as Row[],
  workflowVersions: [] as Row[],
  runs: [] as Row[],
  stepRuns: [] as Row[],
  auditLogs: [] as Row[],
  tasks: [] as Row[],
  projects: [] as Row[],
  comments: [] as Row[],
  attachments: [] as Row[],
  workflowOutbox: [] as Row[],
  domainEventOutbox: [] as Row[],
  workflowTriggerDispatch: [] as Row[],
  memberships: [] as Row[],
};

export function resetStore() {
  store.workflows = [];
  store.workflowVersions = [];
  store.runs = [];
  store.stepRuns = [];
  store.auditLogs = [];
  store.tasks = [];
  store.projects = [];
  store.comments = [];
  store.attachments = [];
  store.workflowOutbox = [];
  store.domainEventOutbox = [];
  store.workflowTriggerDispatch = [];
  store.memberships = [];
  stepRunSeq = 0;
  auditSeq = 0;
  workflowSeq = 0;
  runSeq = 0;
  taskSeq = 0;
  projectSeq = 0;
  commentSeq = 0;
  attachmentSeq = 0;
  voeSeq = 0;
  vehSeq = 0;
  workflowOutboxSeq = 0;
  workflowVersionSeq = 0;
  domainEventOutboxSeq = 0;
  workflowTriggerDispatchSeq = 0;
}

let stepRunSeq = 0;
let auditSeq = 0;
let workflowSeq = 0;
let workflowVersionSeq = 0;
let runSeq = 0;
let taskSeq = 0;
let projectSeq = 0;
let commentSeq = 0;
let attachmentSeq = 0;
let voeSeq = 0;
let vehSeq = 0;
let workflowOutboxSeq = 0;
let domainEventOutboxSeq = 0;
let workflowTriggerDispatchSeq = 0;

function uniqueStepRunViolation(): never {
  const error = new Error(
    "Unique constraint failed on the fields: (`runId`,`stepId`)",
  ) as Error & { code: string };
  error.code = "P2002";
  throw error;
}

function matchesStepId(row: Row, condition: unknown): boolean {
  if (condition === undefined) return true;

  if (condition !== null && typeof condition === "object" && "in" in condition) {
    return (condition as { in: unknown[] }).in.includes(row.stepId as string);
  }

  return row.stepId === condition;
}

/**
 * Status predicate: a bare value, or `{ in: [...] }`.
 *
 * `updateMany` is where a sloppy double does the most damage. Comparing
 * `row.status !== where.status` against a `{ in: [...] }` object is never
 * equal, so every compare-and-set silently matches zero rows. The step claim
 * then looks like a refused claim, and the wrapper reports "already processed"
 * on a step nobody had touched - the exact ghost-execution symptom the retry
 * tests exist to catch, arriving from the test harness instead of the code.
 */
function matchesStatus(row: Row, condition: unknown): boolean {
  if (condition === undefined) return true;

  if (condition !== null && typeof condition === "object" && "in" in condition) {
    return (condition as { in: unknown[] }).in.includes(row.status as string);
  }

  return row.status === condition;
}

/**
 * `lt` on a nullable timestamp, faithful to SQL three-valued logic.
 *
 * Modelled because the stale-run sweep is decided entirely by it, and a double
 * that ignored the predicate would sweep every non-terminal run on the first
 * tick - including runs that are mid-flight and completely healthy.
 *
 * A NULL timestamp does not satisfy `lt`: `NULL < x` is NULL, not true. That is
 * the same reason the sweep carries an explicit `OR` for never-advanced runs
 * rather than relying on this predicate to find them.
 */
function matchesDateLtOn(field: string, row: Row, condition: unknown): boolean {
  if (condition === undefined) return true;

  if (condition === null) return row[field] === null || row[field] === undefined;

  if (
    condition !== null &&
    typeof condition === "object" &&
    "lt" in condition &&
    (condition as { lt: unknown }).lt instanceof Date
  ) {
    const value = row[field];
    if (!(value instanceof Date)) return false;
    return value.getTime() < (condition as { lt: Date }).lt.getTime();
  }

  return true;
}

/**
 * WorkflowRun read, honouring the two relations the evaluator needs.
 *
 * The joined copy is a fresh object each call so a test that mutates a returned
 * snapshot is not silently writing through to the store. The evaluator's whole
 * correctness argument is that it re-reads, so handing back a live reference
 * would fake away the very race under test.
 */
const findUniqueRun = async ({
  where,
  include,
  select,
}: {
  where: Row;
  include?: Row;
  select?: Row;
}) => {
  const run = store.runs.find((row) => row.id === where.id);
  if (!run) return null;

  ensureTestRunSnapshot(run);

  if (select) {
    const picked: Row = {};
    for (const field of Object.keys(select)) {
      if (select[field]) picked[field] = run[field];
    }
    return picked;
  }

  const result: Row = { ...run };

  if (include?.workflow) {
    result.workflow = store.workflows.find((w) => w.id === run.workflowId) ?? null;
  }

  if (include?.stepRuns) {
    result.stepRuns = store.stepRuns
      .filter((s) => s.runId === run.id)
      .map((s) => ({ ...s }));
  }

  return result;
};

const updateRun = async ({ where, data }: { where: Row; data: Row }) => {
  const run = store.runs.find((row) => row.id === where.id);
  if (!run) throw new Error(`WorkflowRun ${String(where.id)} not found`);

  Object.assign(run, data);
  return { ...run };
};

/**
 * Compare-and-set aware `updateMany` on runs.
 *
 * Exists for the context merge, which decides whether it may write by comparing
 * `contextVersion` against the value it read. If this ignored that predicate the
 * merge would appear to succeed on the first attempt every time, and the
 * lost-update test would pass while the production code was still broken.
 */
const updateManyRuns = async ({ where, data }: { where: Row; data: Row }) => {
  const hits = store.runs.filter((row) => {
    if (where.id !== undefined && row.id !== where.id) return false;
    if (
      where.contextVersion !== undefined &&
      row.contextVersion !== where.contextVersion
    ) {
      return false;
    }
    if (where.status !== undefined && !matchesStatus(row, where.status)) {
      return false;
    }
    return true;
  });

  for (const row of hits) {
    for (const [key, value] of Object.entries(data)) {
      const increment = value as { increment?: number } | undefined;

      if (increment && typeof increment === "object" && increment.increment) {
        row[key] = ((row[key] as number) ?? 0) + increment.increment;
        continue;
      }

      row[key] = value;
    }
  }

  return { count: hits.length };
};

/**
 * One `OR` branch, as a conjunction.
 *
 * Every predicate in the branch must hold, so this cannot stop at the first key
 * it recognises. The never-advanced clause has two - `lastAdvancedAt: null` and
 * `startedAt: { lt: cutoff }` - and short-circuiting after the first would apply
 * the aged fallback to runs of any age, sweeping a workflow that started a second
 * ago.
 */
function matchesOrClause(row: Row, clause: Row): boolean {
  if (clause.lastAdvancedAt !== undefined) {
    if (!matchesDateLtOn("lastAdvancedAt", row, clause.lastAdvancedAt)) return false;
  }

  if (clause.startedAt !== undefined) {
    if (!matchesDateLtOn("startedAt", row, clause.startedAt)) return false;
  }

  if (clause.status !== undefined && !matchesStatus(row, clause.status)) {
    return false;
  }

  return true;
}

/**
 * Top-level `where` for the stale-run sweep.
 *
 * `OR` is modelled because the sweep genuinely needs it: never-advanced runs are
 * excluded by a `lt` on a NULL timestamp, so reaching them requires a second
 * disjunct. A double that ignored `OR` would match every row on the first
 * disjunct and hide the case entirely.
 */
function runMatchesWhere(row: Row, where: Row): boolean {
  if (where.id !== undefined && row.id !== where.id) return false;
  if (where.workflowId !== undefined && row.workflowId !== where.workflowId) return false;

  if (where.workflow && typeof where.workflow === "object") {
    const wf = store.workflows.find((w) => w.id === row.workflowId);
    if (!wf) return false;
    const wfWhere = where.workflow as Row;
    if (wfWhere.id !== undefined && wf.id !== wfWhere.id) return false;
    if (wfWhere.orgId !== undefined && wf.orgId !== wfWhere.orgId) return false;
    if (
      wfWhere.organization &&
      typeof wfWhere.organization === "object" &&
      (wfWhere.organization as Row).id !== undefined &&
      wf.orgId !== (wfWhere.organization as Row).id
    ) {
      return false;
    }
  }

  if (!matchesStatus(row, where.status)) return false;

  if (
    where.completedAt === null &&
    row.completedAt !== null &&
    row.completedAt !== undefined
  ) {
    return false;
  }

  if (
    where.startedAt !== undefined &&
    !matchesDateLtOn("startedAt", row, where.startedAt)
  ) {
    return false;
  }

  if (where.OR !== undefined) {
    const branches = (where.OR as Row[]).map((clause) => matchesOrClause(row, clause));
    if (!branches.some(Boolean)) return false;
  }

  return matchesDateLtOn("lastAdvancedAt", row, where.lastAdvancedAt);
}

/**
 * The stale-run sweep's query: filtered, ordered oldest-first, and capped.
 *
 * Ordered and capped because both are the difference between a maintenance pass
 * that is cheap and one that is a table scan. `orderBy` matters just as much -
 * sweeping newest-first would starve the oldest stuck runs indefinitely.
 */
const findManyRuns = async ({
  where = {},
  select,
  include,
  orderBy,
  skip,
  take,
}: {
  where?: Row;
  select?: Row;
  include?: Row;
  orderBy?: Row;
  skip?: number;
  take?: number;
} = {}) => {
  let rows = store.runs.filter((row) => runMatchesWhere(row, where));

  if (orderBy?.lastAdvancedAt) {
    const direction = orderBy.lastAdvancedAt === "desc" ? -1 : 1;
    const asTime = (row: Row) =>
      row.lastAdvancedAt instanceof Date
        ? row.lastAdvancedAt.getTime()
        : Number.POSITIVE_INFINITY;

    rows = [...rows].sort(
      (a, b) => direction * (asTime(a) - asTime(b)),
    );
  } else if (orderBy?.startedAt) {
    const direction = orderBy.startedAt === "desc" ? -1 : 1;
    const asTime = (row: Row) =>
      row.startedAt instanceof Date
        ? row.startedAt.getTime()
        : 0;
    rows = [...rows].sort(
      (a, b) => direction * (asTime(a) - asTime(b)),
    );
  }

  if (typeof skip === "number") rows = rows.slice(skip);
  if (typeof take === "number") rows = rows.slice(0, take);

  return rows.map((row) => {
    if (include) {
      const res: Row = { ...row };
      if (include.workflow) {
        res.workflow = store.workflows.find((w) => w.id === row.workflowId) ?? null;
      }
      if (include.stepRuns) {
        res.stepRuns = store.stepRuns
          .filter((s) => s.runId === row.id)
          .map((s) => ({ ...s }));
      }
      return res;
    }
    if (!select) return { ...row };

    const picked: Row = {};
    for (const field of Object.keys(select)) {
      if (!select[field]) continue;
      if (field === "stepRuns") {
        picked.stepRuns = store.stepRuns
          .filter((s) => s.runId === row.id)
          .map((s) => ({ ...s }));
      } else if (field === "workflow") {
        const wf = store.workflows.find((w) => w.id === row.workflowId) ?? null;
        if (wf && typeof select.workflow === "object" && (select.workflow as Row).select) {
          const wfSelect = (select.workflow as Row).select as Row;
          const wfPicked: Row = {};
          for (const k of Object.keys(wfSelect)) {
            if (wfSelect[k]) wfPicked[k] = wf[k];
          }
          picked.workflow = wfPicked;
        } else {
          picked.workflow = wf ? { ...wf } : null;
        }
      } else {
        picked[field] = row[field];
      }
    }
    return picked;
  });
};

const findFirstRun = async ({
  where = {},
  include,
  select: _select,
}: {
  where?: Row;
  include?: Row;
  select?: Row;
} = {}) => {
  const row = store.runs.find((r) => runMatchesWhere(r, where));
  if (!row) return null;
  const res: Row = { ...row };
  if (include?.workflow) {
    res.workflow = store.workflows.find((w) => w.id === row.workflowId) ?? null;
  }
  if (include?.stepRuns) {
    res.stepRuns = store.stepRuns
      .filter((s) => s.runId === row.id)
      .map((s) => ({ ...s }));
  }
  return res;
};

const countRuns = async ({ where = {} }: { where?: Row } = {}) => {
  return store.runs.filter((row) => runMatchesWhere(row, where)).length;
};

/**
 * Tenant-scoped `updateMany` on workflows.
 *
 * `orgId` is filtered exactly as it is written, so the update-scope test can only
 * pass because the query itself excludes another organization's row. Filtering
 * it out here is what makes the negative cases meaningful: a double that
 * ignored the predicate would return `count: 1` and fail the test, and a test
 * that forced `count: 0` regardless of the predicate would prove nothing about
 * the write it is supposed to be protecting.
 */
const updateManyWorkflows = async ({ where, data }: { where: Row; data: Row }) => {
  const hits = store.workflows.filter((row) => matchesWorkflowWhere(row, where));

  for (const row of hits) {
    for (const [k, v] of Object.entries(data)) {
      if (
        k === "draftRevision" &&
        v &&
        typeof v === "object" &&
        "increment" in (v as Record<string, unknown>)
      ) {
        const current = typeof row.draftRevision === "number" ? row.draftRevision : 1;
        row.draftRevision = current + Number((v as { increment: number }).increment);
      } else {
        row[k] = v;
      }
    }
  }

  return { count: hits.length };
};

function matchesWorkflowWhere(row: Row, where: Row): boolean {
  if (where.id !== undefined) {
    if (where.id && typeof where.id === "object" && Array.isArray((where.id as Row).in)) {
      if (!((where.id as Row).in as string[]).includes(row.id as string)) return false;
    } else if (row.id !== where.id) {
      return false;
    }
  }
  if (where.orgId !== undefined && row.orgId !== where.orgId) return false;
  if (where.isActive !== undefined && row.isActive !== where.isActive) return false;
  if (where.draftRevision !== undefined && row.draftRevision !== where.draftRevision) {
    return false;
  }
  if (where.publishedVersionId !== undefined) {
    if (
      where.publishedVersionId !== null &&
      typeof where.publishedVersionId === "object" &&
      "not" in (where.publishedVersionId as Record<string, unknown>)
    ) {
      const notVal = (where.publishedVersionId as { not: unknown }).not;
      if (notVal === null) {
        if (row.publishedVersionId === null || row.publishedVersionId === undefined) {
          return false;
        }
      } else if (row.publishedVersionId === notVal) {
        return false;
      }
    } else if (row.publishedVersionId !== where.publishedVersionId) {
      return false;
    }
  }
  return true;
}

const findManyWorkflows = async ({
  where = {},
  include,
}: {
  where?: Row;
  include?: Row;
} = {}) => {
  const hits = store.workflows.filter((w) => matchesWorkflowWhere(w, where));
  return hits.map((row) => {
    const res: Row = { ...row };
    if (include?.publishedVersion) {
      res.publishedVersion = row.publishedVersionId
        ? (store.workflowVersions.find((v) => v.id === row.publishedVersionId) ?? null)
        : null;
    }
    return res;
  });
};

const findFirstWorkflow = async ({
  where,
  select,
}: {
  where: Row;
  select?: Row;
}) => {
  const row = store.workflows.find((candidate) =>
    matchesWorkflowWhere(candidate, where),
  );
  if (!row) return null;

  if (!select) return { ...row };

  const picked: Row = {};
  for (const field of Object.keys(select)) {
    if (select[field]) picked[field] = row[field];
  }
  return picked;
};

/**
 * `findUnique` on a workflow, by primary key.
 *
 * Distinct from `findFirst`: the primary key is already unique, so there is no
 * tenant predicate to apply and no ambiguity to resolve. It exists because the
 * REAL `task.create` action resolves the trusted organization from the
 * persisted `Workflow` row (`db.workflow.findUnique({ where: { id } })`) rather
 * than from step inputs - that read is the action's authorization boundary, so
 * a suite that exercises the real action implementation needs it to exist.
 *
 * `select` picks the requested fields only, as Prisma does.
 */
const findUniqueWorkflow = async ({
  where,
  select,
}: {
  where: Row;
  select?: Row;
}) => {
  const row = store.workflows.find((candidate) => candidate.id === where.id);
  if (!row) return null;

  if (!select) return { ...row };

  const picked: Row = {};
  for (const field of Object.keys(select)) {
    if (select[field]) picked[field] = row[field];
  }
  return picked;
};

/**
 * `create` on a workflow, so a create-path test can observe what actually landed.
 *
 * Returns a copy for the same reason `updateMany` does: the node-validation
 * tests assert on the row that was persisted, and handing back a live reference
 * would let a test's later mutation read as something the action wrote.
 */
const createWorkflow = async ({ data }: { data: Row }) => {
  workflowSeq += 1;

  const row: Row = {
    id: `wf_${workflowSeq}`,
    eventId: null,
    isActive: false,
    draftRevision: 1,
    publishedVersionId: null,
    ...data,
  };

  store.workflows.push(row);
  return { ...row };
};

const updateWorkflow = async ({ where, data }: { where: Row; data: Row }) => {
  const row = store.workflows.find((w) => w.id === where.id);
  if (!row) throw new Error(`Workflow ${String(where.id)} not found`);
  for (const [key, value] of Object.entries(data)) {
    row[key] = value;
  }
  return { ...row };
};

const deleteWorkflow = async ({ where }: { where: Row }) => {
  const idx = store.workflows.findIndex((w) => w.id === where.id);
  if (idx === -1) throw new Error(`Workflow ${String(where.id)} not found`);
  const [removed] = store.workflows.splice(idx, 1);
  return { ...removed };
};

const deleteManyWorkflows = async ({ where }: { where?: Row } = {}) => {
  if (!where) {
    const count = store.workflows.length;
    store.workflows.length = 0;
    return { count };
  }
  const before = store.workflows.length;
  store.workflows = store.workflows.filter((w) => {
    if (where.id && typeof where.id === "object" && Array.isArray((where.id as Row).in)) {
      if (((where.id as Row).in as string[]).includes(w.id as string)) return false;
    } else if (where.id !== undefined && w.id === where.id) {
      return false;
    }
    return true;
  });
  return { count: before - store.workflows.length };
};

const createWorkflowVersion = async ({ data }: { data: Row }) => {
  if (
    store.workflowVersions.some(
      (v) =>
        v.workflowId === data.workflowId &&
        v.versionNumber === data.versionNumber,
    )
  ) {
    const err = new Error(
      "Unique constraint failed on the fields: (`workflowId`,`versionNumber`)",
    ) as Error & { code: string };
    err.code = "P2002";
    throw err;
  }

  workflowVersionSeq += 1;
  const row: Row = {
    id: `wfv_${workflowVersionSeq}`,
    publishedAt: new Date(),
    publishedById: null,
    description: null,
    eventId: null,
    ...data,
  };
  store.workflowVersions.push(row);
  return { ...row };
};

const findFirstWorkflowVersion = async ({
  where,
  orderBy,
}: {
  where?: Row;
  orderBy?: Row;
} = {}) => {
  let matches = store.workflowVersions.filter((row) => {
    if (!where) return true;
    if (where.id !== undefined && row.id !== where.id) return false;
    if (where.workflowId !== undefined && row.workflowId !== where.workflowId) {
      return false;
    }
    if (where.orgId !== undefined && row.orgId !== where.orgId) return false;
    return true;
  });

  if (orderBy?.versionNumber === "desc") {
    matches = [...matches].sort(
      (a, b) => Number(b.versionNumber) - Number(a.versionNumber),
    );
  }

  return matches[0] ? { ...matches[0] } : null;
};

const findUniqueWorkflowVersion = async ({ where }: { where: Row }) => {
  const hit = store.workflowVersions.find((row) => {
    if (where.id !== undefined && row.id !== where.id) return false;
    if (where.workflowId !== undefined && row.workflowId !== where.workflowId) {
      return false;
    }
    if (where.orgId !== undefined && row.orgId !== where.orgId) return false;
    return true;
  });
  return hit ? { ...hit } : null;
};

/**
 * `create` on a run.
 *
 * The engine's ignition path (`startWorkflow`) creates the run row, so a suite
 * that drives the real engine needs this delegate rather than a stubbed
 * `workflowRun.create`.
 *
 * The defaults mirror the Prisma schema (`WorkflowRun`): `status` PENDING,
 * `context` an empty object, `contextVersion` 0, `lastAdvancedAt` null and
 * `startedAt` now. `contextVersion` in particular is load-bearing - the
 * compare-and-set in `execution/state.ts` reads it and writes
 * `{ increment: 1 }` against it, so a run row created without it would make
 * every merge compare `undefined` against `undefined` and the CAS would stop
 * meaning anything.
 *
 * A copy is returned, as everywhere else in this double, so a test's later
 * mutation of the returned object cannot read back as something the engine
 * wrote.
 */
const createRun = async ({ data }: { data: Row }) => {
  runSeq += 1;

  const row: Row = {
    id: `run_${runSeq}`,
    status: "PENDING",
    context: {},
    contextVersion: 0,
    lastAdvancedAt: null,
    definitionSnapshot: null,
    definitionHash: null,
    startedAt: new Date(),
    completedAt: null,
    ...data,
  };

  store.runs.push(row);
  return { ...row };
};

const createStepRun = async ({ data }: { data: Row }) => {
  if (
    store.stepRuns.some(
      (s) => s.runId === data.runId && s.stepId === data.stepId,
    )
  ) {
    uniqueStepRunViolation();
  }

  stepRunSeq += 1;

  const row: Row = {
    id: `sr_${stepRunSeq}`,
    status: "PENDING",
    attempts: 0,
    compensationAttempts: 0,
    compensationClaimToken: null,
    compensationLeaseExpiresAt: null,
    inputs: null,
    outputs: null,
    error: null,
    startedAt: null,
    completedAt: null,
    ...data,
  };

  store.stepRuns.push(row);
  return { ...row };
};

/**
 * `createMany` honours the same uniqueness rule as `create`.
 *
 * Prisma's `createMany` omits `skipDuplicates`, so a duplicate raises P2002
 * rather than being quietly dropped. Modelled faithfully so a concurrent
 * evaluator pass writing CANCELLED/SKIPPED rows surfaces as the error it
 * actually is, instead of passing a test with a double that invented a
 * `skipDuplicates` the production call does not have.
 */
const createManyStepRuns = async ({ data }: { data: Row[] }) => {
  for (const entry of data) {
    if (
      store.stepRuns.some(
        (s) => s.runId === entry.runId && s.stepId === entry.stepId,
      )
    ) {
      uniqueStepRunViolation();
    }
  }

  for (const entry of data) {
    stepRunSeq += 1;
    store.stepRuns.push({
      id: `sr_${stepRunSeq}`,
      status: "PENDING",
      attempts: 0,
      compensationAttempts: 0,
      compensationClaimToken: null,
      compensationLeaseExpiresAt: null,
      inputs: null,
      outputs: null,
      error: null,
      startedAt: null,
      completedAt: null,
      ...entry,
    });
  }

  return { count: data.length };
};

const findManyStepRuns = async ({
  where,
  include,
  take,
}: {
  where?: Row;
  include?: Row;
  take?: number;
} = {}) => {
  let hits = store.stepRuns.filter((row) => {
    if (where?.runId !== undefined && row.runId !== where.runId) return false;
    if (where?.status !== undefined && !matchesStatus(row, where.status)) return false;
    if (where?.outboxEvents !== undefined) {
      if ((where.outboxEvents as { none?: Row })?.none) {
        const hasOutbox = store.workflowOutbox.some((o) => o.stepRunId === row.id);
        if (hasOutbox) return false;
      }
    }
    return true;
  });

  if (typeof take === "number") hits = hits.slice(0, take);

  return hits.map((row) => {
    const res: Row = { ...row };
    if (include?.run) {
      attachRun(res, include);
    }
    return res;
  });
};

const findFirstStepRun = async ({
  where,
  include,
}: {
  where: Row;
  include?: Row;
}) => {
  const row = store.stepRuns.find(
    (s) =>
      (where.runId === undefined || s.runId === where.runId) &&
      matchesStepId(s, where.stepId),
  );

  if (!row) return null;

  const result: Row = { ...row };
  attachRun(result, include);

  return result;
};

const findUniqueStepRun = async ({
  where,
  include,
}: {
  where: Row;
  include?: Row;
}) => {
  const row = store.stepRuns.find((s) => s.id === where.id);
  if (!row) return null;

  const result: Row = { ...row };
  attachRun(result, include);

  return result;
};

const updateStepRun = async ({ where, data }: { where: Row; data: Row }) => {
  const row = store.stepRuns.find((s) => s.id === where.id);
  if (!row) throw new Error(`StepRun ${String(where.id)} not found`);

  for (const [key, value] of Object.entries(data)) {
    const increment = value as { increment?: number } | undefined;
    if (increment && typeof increment === "object" && typeof increment.increment === "number") {
      row[key] = ((row[key] as number) ?? 0) + increment.increment;
    } else {
      row[key] = value;
    }
  }
  return { ...row };
};

/**
 * Compare-and-set aware `updateMany`.
 *
 * The hit set is decided by the predicates - `id`, `status`, `runId` and the
 * `stepId: { in: [...] }` list - so a claim that no longer matches its target
 * status is correctly skipped. That is what makes the wrapper's exclusivity
 * observable: without it, "already claimed" would pass because the update
 * happened rather than because the claim was refused.
 */
const updateManyStepRuns = async ({
  where,
  data,
}: {
  where: Row;
  data: Row;
}) => {
  const hits = store.stepRuns.filter((row) => {
    if (where.id !== undefined) {
      if (typeof where.id === "object" && where.id !== null && "in" in where.id) {
        if (!(where.id as { in: unknown[] }).in.includes(row.id)) return false;
      } else if (row.id !== where.id) {
        return false;
      }
    }
    if (where.runId !== undefined && row.runId !== where.runId) return false;
    if (
      where.compensationClaimToken !== undefined &&
      row.compensationClaimToken !== where.compensationClaimToken
    ) {
      return false;
    }
    if (!matchesStepId(row, where.stepId)) return false;

    if (where.run && typeof where.run === "object") {
      const parentRun = store.runs.find((r) => r.id === row.runId);
      const runWhere = where.run as Row;
      if (
        runWhere.status !== undefined &&
        (!parentRun || !matchesStatus(parentRun, runWhere.status))
      ) {
        return false;
      }
    }

    if (where.OR !== undefined && Array.isArray(where.OR)) {
      const orMatched = (where.OR as Row[]).some((clause) => {
        if (clause.status !== undefined && !matchesStatus(row, clause.status)) {
          return false;
        }
        if (clause.compensationLeaseExpiresAt !== undefined) {
          const expiresAt = row.compensationLeaseExpiresAt;
          const condition = clause.compensationLeaseExpiresAt as { lt?: Date };
          if (condition?.lt) {
            if (
              !expiresAt ||
              !(expiresAt instanceof Date) ||
              expiresAt.getTime() >= condition.lt.getTime()
            ) {
              return false;
            }
          }
        }
        if (clause.OR !== undefined && Array.isArray(clause.OR)) {
          const innerMatched = (clause.OR as Row[]).some((inner) => {
            if (
              inner.compensationClaimToken === null &&
              (!row.compensationClaimToken || row.compensationClaimToken === null)
            ) {
              return true;
            }
            if (
              inner.compensationLeaseExpiresAt === null &&
              (!row.compensationLeaseExpiresAt || row.compensationLeaseExpiresAt === null)
            ) {
              return true;
            }
            const leaseCond = inner.compensationLeaseExpiresAt as
              | { lt?: Date }
              | null
              | undefined;
            if (
              leaseCond &&
              typeof leaseCond === "object" &&
              "lt" in leaseCond &&
              leaseCond.lt instanceof Date
            ) {
              const expiresAt = row.compensationLeaseExpiresAt;
              if (
                expiresAt instanceof Date &&
                expiresAt.getTime() < leaseCond.lt.getTime()
              ) {
                return true;
              }
            }
            return false;
          });
          if (!innerMatched) return false;
        }
        return true;
      });
      if (!orMatched) return false;
    } else if (where.status !== undefined && !matchesStatus(row, where.status)) {
      return false;
    }

    return true;
  });

  for (const row of hits) {
    for (const [key, value] of Object.entries(data)) {
      const increment = value as { increment?: number } | undefined;

      if (increment && typeof increment === "object" && typeof increment.increment === "number") {
        row[key] = ((row[key] as number) ?? 0) + increment.increment;
        continue;
      }

      row[key] = value;
    }
  }

  return { count: hits.length };
};

const createAuditLog = async ({ data }: { data: Row }) => {
  auditSeq += 1;

  const row: Row = {
    id: `audit_${auditSeq}`,
    logLevel: "INFO",
    latencyMs: null,
    payload: null,
    createdAt: new Date(),
    ...data,
  };

  store.auditLogs.push(row);
  return { ...row };
};

const findFirstAuditLog = async ({ where }: { where: Row }) => {
  const row = store.auditLogs.find((cand) => {
    if (where.runId !== undefined && cand.runId !== where.runId) return false;
    if (where.stepId !== undefined && cand.stepId !== where.stepId) return false;
    if (where.eventType !== undefined && cand.eventType !== where.eventType) return false;
    return true;
  });
  if (!row) return null;
  return { ...row };
};

const findManyAuditLogs = async ({ where }: { where?: Row } = {}) => {
  return store.auditLogs
    .filter((cand) => {
      if (where?.runId !== undefined && cand.runId !== where.runId) return false;
      if (where?.stepId !== undefined && cand.stepId !== where.stepId) return false;
      if (where?.eventType !== undefined && cand.eventType !== where.eventType) return false;
      return true;
    })
    .map((row) => ({ ...row }));
};

const createTask = async ({ data }: { data: Row }) => {
  taskSeq += 1;
  const cuid = `clx${String(taskSeq).padStart(22, "0")}`;
  const row: Row = {
    id: data.id ?? cuid,
    status: "TODO",
    priority: "MEDIUM",
    description: null,
    assigneeId: null,
    originType: "USER",
    originWorkflowId: null,
    originWorkflowVersionId: null,
    originWorkflowRunId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...data,
  };
  store.tasks.push(row);
  return { ...row };
};

const findUniqueTask = async ({ where, include }: { where: Row; include?: Row }) => {
  const row = store.tasks.find((t) => t.id === where.id);
  if (!row) return null;
  const result: Row = { ...row };
  if (include?.project) {
    result.project = store.projects.find((p) => p.id === row.projectId) ?? null;
  }
  return result;
};

const findFirstTask = async ({ where, select }: { where: Row; select?: Row }) => {
  const row = store.tasks.find((t) => {
    if (where.id !== undefined && t.id !== where.id) return false;
    if (where.projectId !== undefined && t.projectId !== where.projectId) return false;
    if (
      where.project &&
      typeof where.project === "object" &&
      (where.project as Row).orgId !== undefined
    ) {
      const proj = store.projects.find((p) => p.id === t.projectId);
      if (!proj || proj.orgId !== (where.project as Row).orgId) return false;
    }
    return true;
  });
  if (!row) return null;
  if (!select) return { ...row };
  const picked: Row = {};
  for (const k of Object.keys(select)) {
    if (select[k]) picked[k] = row[k];
  }
  return picked;
};

const updateTask = async ({ where, data }: { where: Row; data: Row }) => {
  const row = store.tasks.find((t) => t.id === where.id);
  if (!row) throw new Error(`Task ${String(where.id)} not found`);
  Object.assign(row, data);
  row.updatedAt = new Date();
  return { ...row };
};

const updateManyTasks = async ({ where = {}, data }: { where?: Row; data: Row }) => {
  let count = 0;
  for (const t of store.tasks) {
    if (where.id !== undefined && t.id !== where.id) continue;
    if (where.projectId !== undefined && t.projectId !== where.projectId) continue;
    if (where.status !== undefined) {
      if (typeof where.status === "object" && where.status !== null) {
        if ("not" in where.status && t.status === (where.status as { not: unknown }).not) {
          continue;
        }
        if ("in" in where.status && !(where.status as { in: unknown[] }).in.includes(t.status)) {
          continue;
        }
      } else if (t.status !== where.status) {
        continue;
      }
    }
    Object.assign(t, data);
    t.updatedAt = new Date();
    count++;
  }
  return { count };
};

const deleteTask = async ({ where }: { where: Row }) => {
  const idx = store.tasks.findIndex((t) => t.id === where.id);
  if (idx === -1) throw new Error(`Task ${String(where.id)} not found`);
  const [removed] = store.tasks.splice(idx, 1);
  return { ...removed };
};

const countTasks = async ({ where }: { where?: Row } = {}) => {
  if (!where) return store.tasks.length;
  return store.tasks.filter((t) => {
    if (where.id !== undefined && t.id !== where.id) return false;
    if (where.projectId !== undefined && t.projectId !== where.projectId) return false;
    return true;
  }).length;
};

const createProject = async ({ data }: { data: Row }) => {
  projectSeq += 1;
  const cuid = `clx${String(projectSeq).padStart(22, "0")}`;
  const row: Row = {
    id: data.id ?? cuid,
    name: "Test Project",
    createdAt: new Date(),
    updatedAt: new Date(),
    ...data,
  };
  store.projects.push(row);
  return { ...row };
};

const findFirstProject = async ({ where, select }: { where: Row; select?: Row }) => {
  const row = store.projects.find((p) => {
    if (where.id !== undefined && p.id !== where.id) return false;
    if (where.orgId !== undefined && p.orgId !== where.orgId) return false;
    return true;
  });
  if (!row) return null;
  if (!select) return { ...row };
  const picked: Row = {};
  for (const k of Object.keys(select)) {
    if (select[k]) picked[k] = row[k];
  }
  return picked;
};

const findUniqueProject = async ({ where, select }: { where: Row; select?: Row }) => {
  const row = store.projects.find((p) => p.id === where.id);
  if (!row) return null;
  if (!select) return { ...row };
  const picked: Row = {};
  for (const k of Object.keys(select)) {
    if (select[k]) picked[k] = row[k];
  }
  return picked;
};

const createComment = async ({ data }: { data: Row }) => {
  commentSeq += 1;
  const row: Row = {
    id: data.id ?? `comm_${commentSeq}`,
    createdAt: new Date(),
    ...data,
  };
  store.comments.push(row);
  return { ...row };
};

const countComments = async ({ where }: { where?: Row } = {}) => {
  if (!where) return store.comments.length;
  return store.comments.filter((c) => {
    if (where.taskId !== undefined && c.taskId !== where.taskId) return false;
    return true;
  }).length;
};

const findManyComments = async ({ where }: { where?: Row } = {}) => {
  if (!where) return store.comments.map((c) => ({ ...c }));
  return store.comments
    .filter((c) => {
      if (where.taskId !== undefined && c.taskId !== where.taskId) return false;
      return true;
    })
    .map((c) => ({ ...c }));
};

const createAttachment = async ({ data }: { data: Row }) => {
  attachmentSeq += 1;
  const row: Row = {
    id: data.id ?? `att_${attachmentSeq}`,
    createdAt: new Date(),
    ...data,
  };
  store.attachments.push(row);
  return { ...row };
};

const countAttachments = async ({ where }: { where?: Row } = {}) => {
  if (!where) return store.attachments.length;
  return store.attachments.filter((a) => {
    if (where.taskId !== undefined && a.taskId !== where.taskId) return false;
    return true;
  }).length;
};

const findManyAttachments = async ({ where }: { where?: Row } = {}) => {
  if (!where) return store.attachments.map((a) => ({ ...a }));
  return store.attachments
    .filter((a) => {
      if (where.taskId !== undefined && a.taskId !== where.taskId) return false;
      return true;
    })
    .map((a) => ({ ...a }));
};

const findFirstMembership = async ({ where }: { where: Row }) => {
  const custom = store.memberships?.find(
    (m) => m.userId === where.userId && m.orgId === where.orgId,
  );
  if (custom) return { ...custom };
  return { userId: where.userId, orgId: where.orgId, role: (where.role as string) ?? "ADMIN" };
};

const createVectorOutboxEvent = async ({ data }: { data: Row }) => {
  voeSeq += 1;
  const row: Row = {
    id: `voe_${voeSeq}`,
    status: "PENDING",
    createdAt: new Date(),
    updatedAt: new Date(),
    ...data,
  };
  return { ...row };
};

const updateManyVectorOutboxEvents = async ({ }: { where?: Row; data?: Row } = {}) => {
  return { count: 0 };
};

const upsertVectorEntityHead = async ({ create }: { where?: Row; create?: Row; update?: Row }) => {
  vehSeq += 1;
  return {
    id: `veh_${vehSeq}`,
    orgId: create?.orgId ?? "test-org",
    entityType: create?.entityType ?? "TASK",
    entityId: create?.entityId ?? "test-entity",
    isTombstone: create?.isTombstone ?? false,
    tombstonedAt: null,
    activeGenId: null,
    latestRevision: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
};

const findUniqueVectorEntityHead = async ({ where }: { where: Row }) => {
  return {
    id: where.id ?? `head_default`,
    orgId: "test-org",
    entityType: "TASK",
    entityId: "test-entity",
    isTombstone: true,
    tombstonedAt: new Date(),
    activeGenId: null,
    latestRevision: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
};

function uniqueWorkflowOutboxViolation(): never {
  const error = new Error(
    "Unique constraint failed on the fields: (`dedupeKey`)",
  ) as Error & { code: string };
  error.code = "P2002";
  throw error;
}

const createWorkflowOutbox = async ({ data }: { data: Row }) => {
  if (data.dedupeKey && store.workflowOutbox.some((e) => e.dedupeKey === data.dedupeKey)) {
    uniqueWorkflowOutboxViolation();
  }
  workflowOutboxSeq += 1;
  const row: Row = {
    id: data.id ?? `wfo_${workflowOutboxSeq}`,
    orgId: data.orgId ?? "test-org",
    runId: data.runId,
    stepRunId: data.stepRunId,
    stepId: data.stepId,
    eventType: data.eventType ?? "EXECUTE_WORKFLOW_NODE",
    payload: data.payload ?? {},
    dedupeKey: data.dedupeKey,
    status: data.status ?? "PENDING",
    attempts: data.attempts ?? 0,
    maxAttempts: data.maxAttempts ?? 5,
    nextAttemptAt: data.nextAttemptAt ?? new Date(),
    leaseToken: data.leaseToken ?? null,
    leaseExpiresAt: data.leaseExpiresAt ?? null,
    lastAttemptAt: data.lastAttemptAt ?? null,
    lastError: data.lastError ?? null,
    publishedAt: data.publishedAt ?? null,
    deadLetteredAt: data.deadLetteredAt ?? null,
    dispatchGeneration: data.dispatchGeneration ?? 1,
    createdAt: data.createdAt ?? new Date(),
    updatedAt: data.updatedAt ?? new Date(),
  };
  store.workflowOutbox.push(row);
  return { ...row };
};

const upsertWorkflowOutbox = async ({
  where,
  create,
  update,
}: {
  where: { id?: string; dedupeKey?: string };
  create: Row;
  update: Row;
}) => {
  const existing = store.workflowOutbox.find(
    (e) => (where.id && e.id === where.id) || (where.dedupeKey && e.dedupeKey === where.dedupeKey),
  );
  if (existing) {
    for (const [key, value] of Object.entries(update)) {
      existing[key] = value;
    }
    existing.updatedAt = new Date();
    return { ...existing };
  }
  return createWorkflowOutbox({ data: create });
};

const findUniqueWorkflowOutbox = async ({
  where,
  include,
}: {
  where: { id?: string; dedupeKey?: string };
  include?: { run?: boolean | { select?: { id?: boolean; workflow?: { select?: { orgId?: boolean } } } } };
}) => {
  const row = store.workflowOutbox.find(
    (e) => (where.id && e.id === where.id) || (where.dedupeKey && e.dedupeKey === where.dedupeKey),
  );
  if (!row) return null;
  const res: Row = { ...row };
  if (include?.run) {
    const run = store.runs.find((r) => r.id === row.runId);
    const wf = run ? store.workflows.find((w) => w.id === run.workflowId) : null;
    res.run = run ? { ...run, workflow: wf ? { ...wf } : null } : null;
  }
  return res;
};

function matchesOutboxWhere(row: Row, where?: Row): boolean {
  if (!where) return true;
  if (where.id !== undefined && row.id !== where.id) return false;
  if (where.orgId !== undefined && row.orgId !== where.orgId) return false;
  if (where.runId !== undefined && row.runId !== where.runId) return false;
  if (where.stepRunId !== undefined && row.stepRunId !== where.stepRunId) return false;
  if (where.stepId !== undefined && row.stepId !== where.stepId) return false;
  if (where.dedupeKey !== undefined && row.dedupeKey !== where.dedupeKey) return false;
  if (where.leaseToken !== undefined && row.leaseToken !== where.leaseToken) return false;
  if (where.status !== undefined && !matchesStatus(row, where.status)) return false;

  if (where.nextAttemptAt !== undefined) {
    if (where.nextAttemptAt instanceof Date && (row.nextAttemptAt as Date).getTime() > where.nextAttemptAt.getTime()) {
      return false;
    }
    if (typeof where.nextAttemptAt === "object" && "lte" in (where.nextAttemptAt as { lte: Date })) {
      const target = (where.nextAttemptAt as { lte: Date }).lte;
      if (!(row.nextAttemptAt instanceof Date) || row.nextAttemptAt.getTime() > target.getTime()) {
        return false;
      }
    }
  }

  if (where.leaseExpiresAt !== undefined) {
    if (typeof where.leaseExpiresAt === "object" && "lte" in (where.leaseExpiresAt as { lte: Date })) {
      const target = (where.leaseExpiresAt as { lte: Date }).lte;
      if (!(row.leaseExpiresAt instanceof Date) || row.leaseExpiresAt.getTime() > target.getTime()) {
        return false;
      }
    }
  }

  if (where.OR !== undefined && Array.isArray(where.OR)) {
    const anyMatches = (where.OR as Row[]).some((clause) => matchesOutboxWhere(row, clause));
    if (!anyMatches) return false;
  }

  return true;
}

const findFirstWorkflowOutbox = async ({ where }: { where?: Row } = {}) => {
  const row = store.workflowOutbox.find((candidate) => matchesOutboxWhere(candidate, where));
  return row ? { ...row } : null;
};

const findManyWorkflowOutbox = async ({
  where,
  orderBy,
  take,
}: {
  where?: Row;
  orderBy?: Row;
  take?: number;
} = {}) => {
  let rows = store.workflowOutbox.filter((candidate) => matchesOutboxWhere(candidate, where));
  if (orderBy?.nextAttemptAt) {
    const dir = orderBy.nextAttemptAt === "desc" ? -1 : 1;
    rows.sort((a, b) => {
      const ta = a.nextAttemptAt instanceof Date ? a.nextAttemptAt.getTime() : 0;
      const tb = b.nextAttemptAt instanceof Date ? b.nextAttemptAt.getTime() : 0;
      return dir * (ta - tb);
    });
  }
  if (typeof take === "number") {
    rows = rows.slice(0, take);
  }
  return rows.map((r) => ({ ...r }));
};

const updateWorkflowOutbox = async ({
  where,
  data,
}: {
  where: { id?: string; dedupeKey?: string };
  data: Row;
}) => {
  const row = store.workflowOutbox.find(
    (e) => (where.id && e.id === where.id) || (where.dedupeKey && e.dedupeKey === where.dedupeKey),
  );
  if (!row) throw new Error("WorkflowOutbox row not found");

  for (const [key, value] of Object.entries(data)) {
    const increment = value as { increment?: number } | undefined;
    if (increment && typeof increment === "object" && increment.increment) {
      row[key] = ((row[key] as number) ?? 0) + increment.increment;
    } else {
      row[key] = value;
    }
  }
  row.updatedAt = new Date();
  return { ...row };
};

const updateManyWorkflowOutbox = async ({ where, data }: { where: Row; data: Row }) => {
  const hits = store.workflowOutbox.filter((candidate) => matchesOutboxWhere(candidate, where));
  for (const row of hits) {
    for (const [key, value] of Object.entries(data)) {
      const increment = value as { increment?: number } | undefined;
      if (increment && typeof increment === "object" && increment.increment) {
        row[key] = ((row[key] as number) ?? 0) + increment.increment;
      } else {
        row[key] = value;
      }
    }
    row.updatedAt = new Date();
  }
  return { count: hits.length };
};

const deleteWorkflowOutbox = async ({ where }: { where: { id?: string } }) => {
  const idx = store.workflowOutbox.findIndex((e) => e.id === where.id);
  if (idx === -1) throw new Error("WorkflowOutbox row not found");
  const [removed] = store.workflowOutbox.splice(idx, 1);
  return { ...removed };
};

const deleteManyWorkflowOutbox = async ({ where }: { where?: Row } = {}) => {
  const initialLen = store.workflowOutbox.length;
  store.workflowOutbox = store.workflowOutbox.filter((c) => !matchesOutboxWhere(c, where));
  return { count: initialLen - store.workflowOutbox.length };
};

const createDomainEventOutbox = async ({ data }: { data: Row }) => {
  domainEventOutboxSeq += 1;
  const row: Row = {
    id: `deo_${domainEventOutboxSeq}`,
    eventId: data.eventId || `evt_${domainEventOutboxSeq}`,
    attempts: 0,
    maxAttempts: 5,
    status: data.status || "PENDING",
    workflowEligible: data.workflowEligible ?? true,
    leaseToken: null,
    leaseExpiresAt: null,
    nextAttemptAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...data,
  };
  store.domainEventOutbox.push(row);
  return { ...row };
};

const findManyDomainEventOutbox = async ({
  where = {},
  take,
  select,
}: {
  where?: Row;
  take?: number;
  select?: Row;
} = {}) => {
  let hits = store.domainEventOutbox.filter((r) => {
    if (where.workflowEligible !== undefined && r.workflowEligible !== where.workflowEligible) return false;
    if (where.status !== undefined && r.status !== where.status) return false;
    if (where.orgId !== undefined && r.orgId !== where.orgId) return false;
    if (where.id !== undefined) {
      if (typeof where.id === "object" && where.id !== null && "in" in (where.id as Record<string, unknown>)) {
        const list = (where.id as { in: unknown[] }).in;
        if (!list.includes(r.id)) return false;
      } else if (r.id !== where.id) {
        return false;
      }
    }
    return true;
  });

  if (typeof take === "number") hits = hits.slice(0, take);

  return hits.map((r) => {
    if (!select) return { ...r };
    const picked: Row = {};
    for (const k of Object.keys(select)) {
      if (select[k]) picked[k] = r[k];
    }
    return picked;
  });
};

const updateManyDomainEventOutbox = async ({ where = {}, data }: { where?: Row; data: Row }) => {
  const hits = store.domainEventOutbox.filter((r) => {
    if (where.id !== undefined) {
      if (typeof where.id === "object" && where.id !== null && "in" in (where.id as Record<string, unknown>)) {
        const list = (where.id as { in: unknown[] }).in;
        if (!list.includes(r.id)) return false;
      } else if (r.id !== where.id) {
        return false;
      }
    }
    if (where.leaseToken !== undefined && r.leaseToken !== where.leaseToken) return false;
    return true;
  });

  for (const r of hits) {
    for (const [k, v] of Object.entries(data)) {
      if (k === "attempts" && v && typeof v === "object" && "increment" in (v as Record<string, unknown>)) {
        r.attempts = ((r.attempts as number) || 0) + Number((v as { increment: number }).increment);
      } else {
        r[k] = v;
      }
    }
    r.updatedAt = new Date();
  }
  return { count: hits.length };
};

const countDomainEventOutbox = async ({ where = {} }: { where?: Row } = {}) => {
  const hits = store.domainEventOutbox.filter((r) => {
    if (where.workflowEligible !== undefined && r.workflowEligible !== where.workflowEligible) return false;
    if (where.status !== undefined && r.status !== where.status) return false;
    if (where.leaseExpiresAt !== undefined && typeof where.leaseExpiresAt === "object" && where.leaseExpiresAt !== null) {
      if ("lt" in (where.leaseExpiresAt as Record<string, unknown>)) {
        const threshold = (where.leaseExpiresAt as { lt: Date }).lt;
        if (!r.leaseExpiresAt || (r.leaseExpiresAt as Date).getTime() >= threshold.getTime()) return false;
      }
    }
    return true;
  });
  return hits.length;
};

const findFirstDomainEventOutbox = async ({
  where = {},
  select,
}: {
  where?: Row;
  select?: Row;
} = {}) => {
  const rows = await findManyDomainEventOutbox({ where, take: 1, select });
  return rows[0] || null;
};

const findUniqueDomainEventOutbox = async ({ where }: { where: Row }) => {
  const hit = store.domainEventOutbox.find((r) => {
    if (where.id && r.id === where.id) return true;
    if (where.eventId && r.eventId === where.eventId) return true;
    return false;
  });
  return hit ? { ...hit } : null;
};

const createWorkflowTriggerDispatch = async ({ data }: { data: Row }) => {
  const dup = store.workflowTriggerDispatch.find(
    (r) => r.eventId === data.eventId && r.workflowId === data.workflowId,
  );
  if (dup) {
    const err = new Error("Unique constraint failed on the fields: (`eventId`,`workflowId`)") as Error & { code: string };
    err.code = "P2002";
    throw err;
  }
  workflowTriggerDispatchSeq += 1;
  const row: Row = {
    id: `wtd_${workflowTriggerDispatchSeq}`,
    runId: null,
    status: "PENDING",
    createdAt: new Date(),
    updatedAt: new Date(),
    ...data,
  };
  store.workflowTriggerDispatch.push(row);
  return { ...row };
};

const findUniqueWorkflowTriggerDispatch = async ({ where }: { where: Row }) => {
  const hit = store.workflowTriggerDispatch.find((r) => {
    if (where.id && r.id === where.id) return true;
    if (where.runId && r.runId === where.runId) return true;
    if (where.eventId_workflowId) {
      const { eventId, workflowId } = where.eventId_workflowId as { eventId: string; workflowId: string };
      return r.eventId === eventId && r.workflowId === workflowId;
    }
    return false;
  });
  return hit ? { ...hit } : null;
};

const upsertWorkflowTriggerDispatch = async ({
  where,
  create,
  update,
}: {
  where: Row;
  create: Row;
  update: Row;
}) => {
  const existing = await findUniqueWorkflowTriggerDispatch({ where });
  if (existing) {
    const row = store.workflowTriggerDispatch.find((r) => r.id === existing.id)!;
    Object.assign(row, update, { updatedAt: new Date() });
    return { ...row };
  }
  try {
    return await createWorkflowTriggerDispatch({ data: create });
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === "P2002") {
      const recovered = await findUniqueWorkflowTriggerDispatch({ where });
      if (recovered) {
        Object.assign(recovered, update, { updatedAt: new Date() });
        return { ...recovered };
      }
    }
    throw err;
  }
};

const updateWorkflowTriggerDispatch = async ({ where, data }: { where: Row; data: Row }) => {
  const row = store.workflowTriggerDispatch.find((r) => r.id === where.id);
  if (!row) throw new Error(`WorkflowTriggerDispatch ${String(where.id)} not found`);
  Object.assign(row, data, { updatedAt: new Date() });
  return { ...row };
};

const updateManyWorkflowTriggerDispatch = async ({
  where = {},
  data,
}: {
  where?: Row;
  data: Row;
}) => {
  let count = 0;
  for (const r of store.workflowTriggerDispatch) {
    if (where.id !== undefined && r.id !== where.id) continue;
    if (where.orgId !== undefined && r.orgId !== where.orgId) continue;
    if (where.eventId !== undefined && r.eventId !== where.eventId) continue;
    if (where.workflowId !== undefined && r.workflowId !== where.workflowId) continue;
    if (where.runId === null && r.runId !== null) continue;
    if (where.status !== undefined) {
      if (typeof where.status === "object" && where.status !== null && "in" in where.status) {
        if (!(where.status as { in: unknown[] }).in.includes(r.status)) continue;
      } else if (r.status !== where.status) {
        continue;
      }
    }
    Object.assign(r, data, { updatedAt: new Date() });
    count++;
  }
  return { count };
};

const findManyWorkflowTriggerDispatch = async ({ where = {} }: { where?: Row } = {}) => {
  return store.workflowTriggerDispatch
    .filter((r) => {
      if (where.orgId !== undefined && r.orgId !== where.orgId) return false;
      if (where.eventId !== undefined && r.eventId !== where.eventId) return false;
      if (where.workflowId !== undefined && r.workflowId !== where.workflowId) return false;
      if (where.status !== undefined && r.status !== where.status) return false;
      return true;
    })
    .map((r) => ({ ...r }));
};

const queryRawImpl = async (strings: TemplateStringsArray, ...values: unknown[]) => {
  const text = strings.join("?");
  if (text.includes('FROM "Task"') && values.length > 0) {
    const taskId = values[0] as string;
    const task = store.tasks.find((t) => t.id === taskId);
    if (!task) return [];
    const project = store.projects.find((p) => p.id === task.projectId);
    return [
      {
        id: task.id,
        title: task.title,
        description: task.description ?? null,
        status: task.status,
        priority: task.priority,
        projectId: task.projectId,
        assigneeId: task.assigneeId ?? null,
        createdAt: task.createdAt,
        updatedAt: task.updatedAt,
        orgId: project?.orgId ?? "system",
      },
    ];
  }
  if (text.includes('INSERT INTO "VectorEntityHead"')) {
    vehSeq += 1;
    return [{ id: `head_${vehSeq}`, latestRevision: 1 }];
  }
  if (text.includes('INSERT INTO "VectorOutboxEvent"')) {
    voeSeq += 1;
    return [{ id: `voe_${voeSeq}` }];
  }
  if (text.includes('FROM "VectorEntityHead"') && values.length >= 3) {
    const orgId = values[0] as string;
    const entityType = values[1] as string;
    const entityId = values[2] as string;
    return [
      {
        id: `head_${entityId}`,
        orgId,
        entityType,
        entityId,
        isTombstone: true,
      },
    ];
  }
  if (text.includes('FROM "VectorGeneration"')) {
    return [];
  }
  if (text.includes('FROM "Workflow"') && values.length >= 2) {
    const workflowId = values[0] as string;
    const orgId = values[1] as string;
    const wf = store.workflows.find((w) => w.id === workflowId && w.orgId === orgId);
    if (!wf) return [];
    return [
      {
        id: wf.id,
        orgId: wf.orgId,
        name: wf.name,
        definition: wf.definition,
        uiNodes: wf.uiNodes,
        uiEdges: wf.uiEdges,
        eventId: wf.eventId ?? null,
        isActive: wf.isActive,
        publishedVersionId: wf.publishedVersionId,
        draftRevision: wf.draftRevision,
        description: wf.description ?? null,
        createdAt: wf.createdAt ?? new Date(),
        updatedAt: wf.updatedAt ?? new Date(),
      },
    ];
  }
  if (text.includes('FROM "DomainEventOutbox"')) {
    const now = new Date();
    const rows = store.domainEventOutbox.filter((e) => {
      if (e.workflowEligible !== true) return false;
      if (e.status !== "PENDING") return false;
      if (e.nextAttemptAt instanceof Date && e.nextAttemptAt.getTime() > now.getTime()) {
        return false;
      }
      if (e.leaseExpiresAt instanceof Date && e.leaseExpiresAt.getTime() >= now.getTime()) {
        return false;
      }
      return true;
    });
    return rows.map((r) => ({ id: r.id }));
  }
  return [];
};

const executeRawImpl = async () => {
  return 0;
};

/**
 * Transactional wrapper, in both of Prisma's shapes.
 *
 * Callback form runs the function against the same double. Array form is
 * awaited in order, which is what the stale-run sweep uses to pair a step's
 * status change with the audit row that explains it.
 *
 * A real rollback is NOT simulated in either form: there is no failure injection,
 * so a test asserting atomicity here is asserting that the writes are ENCLOSED,
 * not that a mid-transaction failure would undo the first. That guarantee belongs
 * to Postgres and is covered by the migration and live verification, not here.
 */
type TransactionCapableDouble = PrismaDouble;

const runTransaction = <T>(
  fn: (tx: TransactionCapableDouble) => Promise<T>,
): Promise<T> => fn(prismaDouble as unknown as TransactionCapableDouble);

/**
 * Array form, awaited in order.
 *
 * Prisma's array form takes already-constructed `PrismaPromise`s, not thunks, so
 * the entries are awaited directly. Thunks are also accepted because the
 * distinction is invisible at the call site and an easy thing to get wrong: the
 * alternative - calling every entry - throws `operation is not a function` on the
 * first promise, and only on the failure paths that reach it.
 */
const runTransactionArray = async (
  operations: Array<Promise<unknown> | (() => Promise<unknown>)>,
): Promise<unknown[]> => {
  const results: unknown[] = [];
  for (const operation of operations) {
    results.push(
      typeof operation === "function"
        ? await (operation as () => Promise<unknown>)()
        : await operation,
    );
  }
  return results;
};

/**
 * The un-mocked transaction body.
 *
 * Kept separate from the `jest.fn` that wraps it. Restoring a mock from itself
 * - `mock.mockImplementation(realImplementations.transaction)` where that
 * property IS the mock - makes every call recurse until the stack gives out,
 * which surfaces as `RangeError: Maximum call stack size exceeded` at the
 * assertion rather than as the bug it actually is.
 */
const transactionImpl = (arg: unknown) => {
  if (Array.isArray(arg)) {
    return runTransactionArray(
      arg as Array<Promise<unknown> | (() => Promise<unknown>)>,
    );
  }
  return runTransaction(arg as (tx: TransactionCapableDouble) => Promise<unknown>);
};

const transaction = jest.fn(transactionImpl);

/**
 * The double's shape, written out so `$extends` can return it.
 *
 * `$extends` refers to `prismaDouble` from inside its own initializer, so
 * without this annotation TypeScript cannot infer the type and reports the const
 * as an implicit `any` - the circular reference defeats inference.
 */
type PrismaDouble = {
  $transaction: typeof transaction;
  $connect: () => Promise<void>;
  $disconnect: () => Promise<void>;
  $extends: jest.Mock;
  $queryRaw: jest.Mock;
  $executeRaw: jest.Mock;
  workflow: {
    findFirst: jest.Mock;
    findUnique: jest.Mock;
    findMany: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
    create: jest.Mock;
    delete: jest.Mock;
    deleteMany: jest.Mock;
  };
  workflowVersion: {
    create: jest.Mock;
    findFirst: jest.Mock;
    findUnique: jest.Mock;
  };
  workflowRun: {
    findUnique: jest.Mock;
    findFirst: jest.Mock;
    findMany: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
    count: jest.Mock;
  };
  stepRun: {
    create: jest.Mock;
    createMany: jest.Mock;
    findMany: jest.Mock;
    findFirst: jest.Mock;
    findUnique: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
  };
  executionAuditLog: {
    create: jest.Mock;
    findFirst: jest.Mock;
    findMany: jest.Mock;
  };
  task: {
    create: jest.Mock;
    findUnique: jest.Mock;
    findFirst: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
    delete: jest.Mock;
    count: jest.Mock;
  };
  project: {
    create: jest.Mock;
    findFirst: jest.Mock;
    findUnique: jest.Mock;
  };
  comment: {
    create: jest.Mock;
    count: jest.Mock;
    findMany: jest.Mock;
  };
  attachment: {
    create: jest.Mock;
    count: jest.Mock;
    findMany: jest.Mock;
  };
  membership: {
    findFirst: jest.Mock;
  };
  vectorOutboxEvent: {
    create: jest.Mock;
    updateMany: jest.Mock;
  };
  vectorEntityHead: {
    upsert: jest.Mock;
    findUnique: jest.Mock;
    findUniqueOrThrow: jest.Mock;
  };
  workflowOutbox: {
    create: jest.Mock;
    upsert: jest.Mock;
    findUnique: jest.Mock;
    findFirst: jest.Mock;
    findMany: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
    delete: jest.Mock;
    deleteMany: jest.Mock;
  };
  domainEventOutbox: {
    create: jest.Mock;
    findMany: jest.Mock;
    findFirst: jest.Mock;
    findUnique: jest.Mock;
    updateMany: jest.Mock;
    count: jest.Mock;
  };
  workflowTriggerDispatch: {
    create: jest.Mock;
    upsert: jest.Mock;
    findUnique: jest.Mock;
    findMany: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
  };
};

/**
 * `$extends` and the lifecycle no-ops.
 *
 * `src/lib/prisma/extended.ts` calls `db.$extends({...})` at module scope, and
 * several modules in the workflow engine's import graph reach it. Without this,
 * the double is only usable from a test that happens to mock every one of those
 * modules - which is a property of the test rather than of the code, and it
 * breaks the moment an import is added for an unrelated reason.
 *
 * Returning the double itself is faithful: Prisma's `$extends` returns a client
 * carrying the same model delegates, which is all the workflow engine uses. The
 * audit-logging extension is not modelled, because nothing under test reads it.
 */
const lifecycleNoop = async () => undefined;

const extend = jest.fn((): PrismaDouble => prismaDouble);

export const prismaDouble: PrismaDouble = {
  $transaction: transaction,
  $connect: lifecycleNoop,
  $disconnect: lifecycleNoop,
  $extends: extend,
  $queryRaw: jest.fn(queryRawImpl),
  $executeRaw: jest.fn(executeRawImpl),

  workflow: {
    findFirst: jest.fn(findFirstWorkflow),
    findUnique: jest.fn(findUniqueWorkflow),
    findMany: jest.fn(findManyWorkflows),
    update: jest.fn(updateWorkflow),
    updateMany: jest.fn(updateManyWorkflows),
    create: jest.fn(createWorkflow),
    delete: jest.fn(deleteWorkflow),
    deleteMany: jest.fn(deleteManyWorkflows),
  },

  workflowVersion: {
    create: jest.fn(createWorkflowVersion),
    findFirst: jest.fn(findFirstWorkflowVersion),
    findUnique: jest.fn(findUniqueWorkflowVersion),
  },

  workflowRun: {
    findUnique: jest.fn(findUniqueRun),
    findFirst: jest.fn(findFirstRun),
    findMany: jest.fn(findManyRuns),
    create: jest.fn(createRun),
    update: jest.fn(updateRun),
    updateMany: jest.fn(updateManyRuns),
    count: jest.fn(countRuns),
  },

  stepRun: {
    create: jest.fn(createStepRun),
    createMany: jest.fn(createManyStepRuns),
    findMany: jest.fn(findManyStepRuns),
    findFirst: jest.fn(findFirstStepRun),
    findUnique: jest.fn(findUniqueStepRun),
    update: jest.fn(updateStepRun),
    updateMany: jest.fn(updateManyStepRuns),
  },

  executionAuditLog: {
    create: jest.fn(createAuditLog),
    findFirst: jest.fn(findFirstAuditLog),
    findMany: jest.fn(findManyAuditLogs),
  },

  task: {
    create: jest.fn(createTask),
    findUnique: jest.fn(findUniqueTask),
    findFirst: jest.fn(findFirstTask),
    update: jest.fn(updateTask),
    updateMany: jest.fn(updateManyTasks),
    delete: jest.fn(deleteTask),
    count: jest.fn(countTasks),
  },

  project: {
    create: jest.fn(createProject),
    findFirst: jest.fn(findFirstProject),
    findUnique: jest.fn(findUniqueProject),
  },

  comment: {
    create: jest.fn(createComment),
    count: jest.fn(countComments),
    findMany: jest.fn(findManyComments),
  },

  attachment: {
    create: jest.fn(createAttachment),
    count: jest.fn(countAttachments),
    findMany: jest.fn(findManyAttachments),
  },

  membership: {
    findFirst: jest.fn(findFirstMembership),
  },

  vectorOutboxEvent: {
    create: jest.fn(createVectorOutboxEvent),
    updateMany: jest.fn(updateManyVectorOutboxEvents),
  },

  vectorEntityHead: {
    upsert: jest.fn(upsertVectorEntityHead),
    findUnique: jest.fn(findUniqueVectorEntityHead),
    findUniqueOrThrow: jest.fn(findUniqueVectorEntityHead),
  },

  workflowOutbox: {
    create: jest.fn(createWorkflowOutbox),
    upsert: jest.fn(upsertWorkflowOutbox),
    findUnique: jest.fn(findUniqueWorkflowOutbox),
    findFirst: jest.fn(findFirstWorkflowOutbox),
    findMany: jest.fn(findManyWorkflowOutbox),
    update: jest.fn(updateWorkflowOutbox),
    updateMany: jest.fn(updateManyWorkflowOutbox),
    delete: jest.fn(deleteWorkflowOutbox),
    deleteMany: jest.fn(deleteManyWorkflowOutbox),
  },

  domainEventOutbox: {
    create: jest.fn(createDomainEventOutbox),
    findMany: jest.fn(findManyDomainEventOutbox),
    findFirst: jest.fn(findFirstDomainEventOutbox),
    findUnique: jest.fn(findUniqueDomainEventOutbox),
    updateMany: jest.fn(updateManyDomainEventOutbox),
    count: jest.fn(countDomainEventOutbox),
  },

  workflowTriggerDispatch: {
    create: jest.fn(createWorkflowTriggerDispatch),
    upsert: jest.fn(upsertWorkflowTriggerDispatch),
    findUnique: jest.fn(findUniqueWorkflowTriggerDispatch),
    findMany: jest.fn(findManyWorkflowTriggerDispatch),
    update: jest.fn(updateWorkflowTriggerDispatch),
    updateMany: jest.fn(updateManyWorkflowTriggerDispatch),
  },
};

const realImplementations = {
  findUniqueRun,
  findFirstRun,
  findManyRuns,
  countRuns,
  createRun,
  updateRun,
  updateManyRuns,
  updateManyWorkflows,
  findFirstWorkflow,
  findUniqueWorkflow,
  findManyWorkflows,
  updateWorkflow,
  updateManyWorkflows,
  createWorkflow,
  deleteWorkflow,
  deleteManyWorkflows,
  createWorkflowVersion,
  findFirstWorkflowVersion,
  findUniqueWorkflowVersion,
  createStepRun,
  createManyStepRuns,
  findManyStepRuns,
  findFirstStepRun,
  findUniqueStepRun,
  updateStepRun,
  updateManyStepRuns,
  createAuditLog,
  findFirstAuditLog,
  findManyAuditLogs,
  createTask,
  findUniqueTask,
  findFirstTask,
  updateTask,
  updateManyTasks,
  deleteTask,
  countTasks,
  createProject,
  findFirstProject,
  findUniqueProject,
  createComment,
  countComments,
  findManyComments,
  createAttachment,
  countAttachments,
  findManyAttachments,
  findFirstMembership,
  createVectorOutboxEvent,
  updateManyVectorOutboxEvents,
  upsertVectorEntityHead,
  findUniqueVectorEntityHead,
  createWorkflowOutbox,
  upsertWorkflowOutbox,
  findUniqueWorkflowOutbox,
  findFirstWorkflowOutbox,
  findManyWorkflowOutbox,
  updateWorkflowOutbox,
  updateManyWorkflowOutbox,
  deleteWorkflowOutbox,
  deleteManyWorkflowOutbox,
  createDomainEventOutbox,
  findManyDomainEventOutbox,
  findFirstDomainEventOutbox,
  findUniqueDomainEventOutbox,
  updateManyDomainEventOutbox,
  countDomainEventOutbox,
  createWorkflowTriggerDispatch,
  findUniqueWorkflowTriggerDispatch,
  findManyWorkflowTriggerDispatch,
  upsertWorkflowTriggerDispatch,
  updateWorkflowTriggerDispatch,
  updateManyWorkflowTriggerDispatch,
  queryRawImpl,
  executeRawImpl,
  runTransaction,
  runTransactionArray,
  transaction: transactionImpl,
  $extends: extend,
};

/**
 * Reinstall the real filtering behaviour.
 *
 * `jest.clearAllMocks()` only clears call history, so a test that stubs
 * `updateMany` to return a fixed count leaves that stub in place for every
 * later test in the file - which silently turns the shared double into a
 * permissive stub and makes CAS tests pass without exercising a CAS.
 */
export function restoreWorkflowDouble(): void {
  prismaDouble.workflow.findFirst.mockImplementation(realImplementations.findFirstWorkflow);
  prismaDouble.workflow.findUnique.mockImplementation(realImplementations.findUniqueWorkflow);
  prismaDouble.workflow.findMany.mockImplementation(realImplementations.findManyWorkflows);
  prismaDouble.workflow.update.mockImplementation(realImplementations.updateWorkflow);
  prismaDouble.workflow.updateMany.mockImplementation(realImplementations.updateManyWorkflows);
  prismaDouble.workflow.create.mockImplementation(realImplementations.createWorkflow);
  prismaDouble.workflow.delete.mockImplementation(realImplementations.deleteWorkflow);
  prismaDouble.workflow.deleteMany.mockImplementation(realImplementations.deleteManyWorkflows);
  prismaDouble.workflowVersion.create.mockImplementation(realImplementations.createWorkflowVersion);
  prismaDouble.workflowVersion.findFirst.mockImplementation(realImplementations.findFirstWorkflowVersion);
  prismaDouble.workflowVersion.findUnique.mockImplementation(realImplementations.findUniqueWorkflowVersion);
  prismaDouble.workflowRun.findUnique.mockImplementation(realImplementations.findUniqueRun);
  prismaDouble.workflowRun.findFirst.mockImplementation(realImplementations.findFirstRun);
  prismaDouble.workflowRun.findMany.mockImplementation(realImplementations.findManyRuns);
  prismaDouble.workflowRun.count.mockImplementation(realImplementations.countRuns);
  prismaDouble.workflowRun.create.mockImplementation(realImplementations.createRun);
  prismaDouble.workflowRun.update.mockImplementation(realImplementations.updateRun);
  prismaDouble.workflowRun.updateMany.mockImplementation(realImplementations.updateManyRuns);
  prismaDouble.stepRun.create.mockImplementation(realImplementations.createStepRun);
  prismaDouble.stepRun.createMany.mockImplementation(
    realImplementations.createManyStepRuns,
  );
  prismaDouble.stepRun.findMany.mockImplementation(realImplementations.findManyStepRuns);
  prismaDouble.stepRun.findFirst.mockImplementation(realImplementations.findFirstStepRun);
  prismaDouble.stepRun.findUnique.mockImplementation(realImplementations.findUniqueStepRun);
  prismaDouble.stepRun.update.mockImplementation(realImplementations.updateStepRun);
  prismaDouble.stepRun.updateMany.mockImplementation(
    realImplementations.updateManyStepRuns,
  );
  prismaDouble.executionAuditLog.create.mockImplementation(
    realImplementations.createAuditLog,
  );
  prismaDouble.executionAuditLog.findFirst.mockImplementation(
    realImplementations.findFirstAuditLog,
  );
  prismaDouble.executionAuditLog.findMany.mockImplementation(
    realImplementations.findManyAuditLogs,
  );
  prismaDouble.task.create.mockImplementation(realImplementations.createTask);
  prismaDouble.task.findUnique.mockImplementation(realImplementations.findUniqueTask);
  prismaDouble.task.findFirst.mockImplementation(realImplementations.findFirstTask);
  prismaDouble.task.update.mockImplementation(realImplementations.updateTask);
  prismaDouble.task.updateMany.mockImplementation(realImplementations.updateManyTasks);
  prismaDouble.task.delete.mockImplementation(realImplementations.deleteTask);
  prismaDouble.task.count.mockImplementation(realImplementations.countTasks);
  prismaDouble.project.create.mockImplementation(realImplementations.createProject);
  prismaDouble.project.findFirst.mockImplementation(realImplementations.findFirstProject);
  prismaDouble.project.findUnique.mockImplementation(realImplementations.findUniqueProject);
  prismaDouble.comment.create.mockImplementation(realImplementations.createComment);
  prismaDouble.comment.count.mockImplementation(realImplementations.countComments);
  prismaDouble.comment.findMany.mockImplementation(realImplementations.findManyComments);
  prismaDouble.attachment.create.mockImplementation(realImplementations.createAttachment);
  prismaDouble.attachment.count.mockImplementation(realImplementations.countAttachments);
  prismaDouble.attachment.findMany.mockImplementation(realImplementations.findManyAttachments);
  prismaDouble.membership.findFirst.mockImplementation(realImplementations.findFirstMembership);
  prismaDouble.vectorOutboxEvent.create.mockImplementation(realImplementations.createVectorOutboxEvent);
  prismaDouble.vectorOutboxEvent.updateMany.mockImplementation(realImplementations.updateManyVectorOutboxEvents);
  prismaDouble.vectorEntityHead.upsert.mockImplementation(realImplementations.upsertVectorEntityHead);
  prismaDouble.vectorEntityHead.findUnique.mockImplementation(realImplementations.findUniqueVectorEntityHead);
  prismaDouble.vectorEntityHead.findUniqueOrThrow.mockImplementation(realImplementations.findUniqueVectorEntityHead);
  prismaDouble.workflowOutbox.create.mockImplementation(realImplementations.createWorkflowOutbox);
  prismaDouble.workflowOutbox.upsert.mockImplementation(realImplementations.upsertWorkflowOutbox);
  prismaDouble.workflowOutbox.findUnique.mockImplementation(realImplementations.findUniqueWorkflowOutbox);
  prismaDouble.workflowOutbox.findFirst.mockImplementation(realImplementations.findFirstWorkflowOutbox);
  prismaDouble.workflowOutbox.findMany.mockImplementation(realImplementations.findManyWorkflowOutbox);
  prismaDouble.workflowOutbox.update.mockImplementation(realImplementations.updateWorkflowOutbox);
  prismaDouble.workflowOutbox.updateMany.mockImplementation(realImplementations.updateManyWorkflowOutbox);
  prismaDouble.workflowOutbox.delete.mockImplementation(realImplementations.deleteWorkflowOutbox);
  prismaDouble.workflowOutbox.deleteMany.mockImplementation(realImplementations.deleteManyWorkflowOutbox);
  prismaDouble.domainEventOutbox.create.mockImplementation(realImplementations.createDomainEventOutbox);
  prismaDouble.domainEventOutbox.findMany.mockImplementation(realImplementations.findManyDomainEventOutbox);
  prismaDouble.domainEventOutbox.findFirst.mockImplementation(realImplementations.findFirstDomainEventOutbox);
  prismaDouble.domainEventOutbox.findUnique.mockImplementation(realImplementations.findUniqueDomainEventOutbox);
  prismaDouble.domainEventOutbox.updateMany.mockImplementation(realImplementations.updateManyDomainEventOutbox);
  prismaDouble.domainEventOutbox.count.mockImplementation(realImplementations.countDomainEventOutbox);
  prismaDouble.workflowTriggerDispatch.create.mockImplementation(realImplementations.createWorkflowTriggerDispatch);
  prismaDouble.workflowTriggerDispatch.upsert.mockImplementation(realImplementations.upsertWorkflowTriggerDispatch);
  prismaDouble.workflowTriggerDispatch.findUnique.mockImplementation(realImplementations.findUniqueWorkflowTriggerDispatch);
  prismaDouble.workflowTriggerDispatch.findMany.mockImplementation(realImplementations.findManyWorkflowTriggerDispatch);
  prismaDouble.workflowTriggerDispatch.update.mockImplementation(realImplementations.updateWorkflowTriggerDispatch);
  prismaDouble.workflowTriggerDispatch.updateMany.mockImplementation(realImplementations.updateManyWorkflowTriggerDispatch);
  prismaDouble.$queryRaw.mockImplementation(realImplementations.queryRawImpl);
  prismaDouble.$executeRaw.mockImplementation(realImplementations.executeRawImpl);
  prismaDouble.$transaction.mockImplementation(realImplementations.transaction);
  prismaDouble.$extends.mockImplementation(realImplementations.$extends);
}
