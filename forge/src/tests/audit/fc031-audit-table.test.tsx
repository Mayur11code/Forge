/**
 * @jest-environment jsdom
 */

// src/tests/audit/fc031-audit-table.test.tsx
/**
 * FC-031: AuditLogTable Component Verification Suite
 */

import React from "react";
import "@testing-library/jest-dom";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AuditLogTable } from "@/features/audit/components/AuditLogTable";
import * as auditActions from "@/app/actions/audit/getAuditLogs";

jest.mock("@/app/actions/audit/getAuditLogs", () => ({
  getAuditLogsAction: jest.fn(),
}));

describe("FC-031 UI: AuditLogTable", () => {
  const ORG_ID = "org_ui_audit_test";
  const mockEntries = [
    {
      id: "entry_1",
      timestamp: "2026-11-28T12:00:00.000Z",
      actor: "Operator: admin_1",
      actorUserId: "admin_1",
      eventCategory: "OPERATOR_CONTROL" as const,
      eventType: "OPERATOR_STEP_RETRY",
      entityType: "WorkflowRun",
      entityId: "run_alpha",
      status: "SUCCESS" as const,
      message: "Operator retried failed step step_3",
      metadata: { reason: "Manual intervention" },
    },
    {
      id: "entry_2",
      timestamp: "2026-11-28T12:05:00.000Z",
      actor: "System / workflow",
      actorUserId: null,
      eventCategory: "SAGA_COMPENSATION" as const,
      eventType: "COMPENSATION_COMPLETED",
      entityType: "WorkflowRun",
      entityId: "run_beta",
      status: "COMPENSATED" as const,
      message: "Successfully rolled back task creation",
      metadata: null,
    },
    {
      id: "entry_3",
      timestamp: "2026-11-28T12:10:00.000Z",
      actor: "Security Boundary",
      actorUserId: null,
      eventCategory: "SECURITY_EVENT" as const,
      eventType: "SSRF_BLOCKED",
      entityType: "Webhook",
      entityId: "wh_1",
      status: "SECURITY_BLOCKED" as const,
      message: "Blocked outbound connection to loopback",
      metadata: { blockedHost: "127.0.0.1" },
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    (auditActions.getAuditLogsAction as jest.Mock).mockResolvedValue({
      entries: mockEntries,
      total: 3,
      page: 1,
      pageSize: 15,
      totalPages: 1,
    });
  });

  it("renders audit table header, columns, and records", async () => {
    render(<AuditLogTable orgId={ORG_ID} />);

    // Shows loading state first
    expect(screen.getByText("Loading organizational execution logs...")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("OPERATOR_STEP_RETRY")).toBeInTheDocument();
      expect(screen.getByText("COMPENSATION_COMPLETED")).toBeInTheDocument();
      expect(screen.getByText("SSRF_BLOCKED")).toBeInTheDocument();
    });

    // Verify badges
    expect(screen.getByText("OPERATOR")).toBeInTheDocument();
    expect(screen.getByText("COMPENSATION")).toBeInTheDocument();
    expect(screen.getByText("SECURITY")).toBeInTheDocument();

    expect(screen.getByText("SUCCESS")).toBeInTheDocument();
    expect(screen.getByText("COMPENSATED")).toBeInTheDocument();
    expect(screen.getByText("SECURITY_BLOCKED")).toBeInTheDocument();
  });

  it("supports filtering by event category", async () => {
    render(<AuditLogTable orgId={ORG_ID} />);

    await waitFor(() => {
      expect(screen.getByText("OPERATOR_STEP_RETRY")).toBeInTheDocument();
    });

    const categorySelect = screen.getByLabelText("Event Category Filter");
    fireEvent.change(categorySelect, { target: { value: "SECURITY_EVENT" } });

    await waitFor(() => {
      expect(auditActions.getAuditLogsAction).toHaveBeenCalledWith(
        expect.objectContaining({
          orgId: ORG_ID,
          eventCategory: "SECURITY_EVENT",
          page: 1,
        })
      );
    });
  });

  it("supports filtering by status", async () => {
    render(<AuditLogTable orgId={ORG_ID} />);

    await waitFor(() => {
      expect(screen.getByText("OPERATOR_STEP_RETRY")).toBeInTheDocument();
    });

    const statusSelect = screen.getByLabelText("Status Filter");
    fireEvent.change(statusSelect, { target: { value: "COMPENSATED" } });

    await waitFor(() => {
      expect(auditActions.getAuditLogsAction).toHaveBeenCalledWith(
        expect.objectContaining({
          orgId: ORG_ID,
          status: "COMPENSATED",
          page: 1,
        })
      );
    });
  });

  it("opens metadata payload dialog when Payload button is clicked", async () => {
    render(<AuditLogTable orgId={ORG_ID} />);

    await waitFor(() => {
      expect(screen.getByText("OPERATOR_STEP_RETRY")).toBeInTheDocument();
    });

    const payloadButtons = screen.getAllByText("Payload");
    fireEvent.click(payloadButtons[0]);

    // Modal opens showing metadata
    expect(screen.getByText(/Audit Payload · OPERATOR_STEP_RETRY/)).toBeInTheDocument();
    expect(screen.getByText(/Manual intervention/)).toBeInTheDocument();

    // Close button dismisses modal
    fireEvent.click(screen.getByText("Close"));
    expect(screen.queryByText(/Audit Payload · OPERATOR_STEP_RETRY/)).not.toBeInTheDocument();
  });

  it("renders empty state when no records exist", async () => {
    (auditActions.getAuditLogsAction as jest.Mock).mockResolvedValue({
      entries: [],
      total: 0,
      page: 1,
      pageSize: 15,
      totalPages: 1,
    });

    render(<AuditLogTable orgId={ORG_ID} />);

    await waitFor(() => {
      expect(screen.getByText("No audit events found")).toBeInTheDocument();
      expect(
        screen.getByText(
          "No execution records, saga compensations, or security incidents match the selected filters."
        )
      ).toBeInTheDocument();
    });
  });
});
