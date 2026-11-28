/**
 * @jest-environment jsdom
 */
// src/tests/agent/fc028-proposal-approval.test.ts

import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ToolProposalCard } from "@/features/organizations/components/ai/ToolProposalCard";

describe("FC-028: Inline Tool Proposal Review & Human Approval UX", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("renders pending task creation proposal card with formatted fields", () => {
    render(
      <ToolProposalCard
        sessionId="sess-1"
        executionId="exec-1"
        toolName="createTask"
        status="PENDING_CONFIRMATION"
        proposal={{
          summary: "Create a task 'Fix Redis Leak' in project 'Platform'",
          fields: [
            { label: "Title", value: "Fix Redis Leak" },
            { label: "Project", value: "Platform" },
            { label: "Priority", value: "HIGH" },
          ],
        }}
      />
    );

    expect(screen.getByTestId("tool-proposal-card")).toBeInTheDocument();
    expect(screen.getByText("Proposed Action: Create Task")).toBeInTheDocument();
    expect(
      screen.getByText("Create a task 'Fix Redis Leak' in project 'Platform'")
    ).toBeInTheDocument();
    expect(screen.getByTestId("proposal-status-pending")).toHaveTextContent("Awaiting Approval");
    expect(screen.getByText("Fix Redis Leak")).toBeInTheDocument();
    expect(screen.getByText("Platform")).toBeInTheDocument();
    expect(screen.getByTestId("proposal-approve-btn")).toBeInTheDocument();
    expect(screen.getByTestId("proposal-reject-btn")).toBeInTheDocument();
  });

  it("calls /confirm endpoint when user clicks Approve", async () => {
    const onDecidedMock = jest.fn();
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ executionId: "exec-1", status: "PENDING" }),
    });
    global.fetch = mockFetch;

    render(
      <ToolProposalCard
        sessionId="sess-123"
        executionId="exec-456"
        toolName="createTask"
        status="PENDING_CONFIRMATION"
        proposal={{
          summary: "Create task",
          fields: [{ label: "Title", value: "Sample Task" }],
        }}
        onDecided={onDecidedMock}
      />
    );

    const approveBtn = screen.getByTestId("proposal-approve-btn");
    fireEvent.click(approveBtn);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/agent/session/sess-123/executions/exec-456/confirm",
        expect.objectContaining({ method: "POST" })
      );
    });

    await waitFor(() => {
      expect(screen.getByTestId("proposal-status-approved")).toHaveTextContent("Approved");
      expect(onDecidedMock).toHaveBeenCalledWith("confirm");
    });
  });

  it("calls /cancel endpoint when user clicks Reject", async () => {
    const onDecidedMock = jest.fn();
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ executionId: "exec-456", status: "CANCELLED" }),
    });
    global.fetch = mockFetch;

    render(
      <ToolProposalCard
        sessionId="sess-123"
        executionId="exec-456"
        toolName="updateTask"
        status="PENDING_CONFIRMATION"
        proposal={{
          summary: "Update task priority to URGENT",
          fields: [{ label: "Priority", value: "URGENT" }],
        }}
        onDecided={onDecidedMock}
      />
    );

    const rejectBtn = screen.getByTestId("proposal-reject-btn");
    fireEvent.click(rejectBtn);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/agent/session/sess-123/executions/exec-456/cancel",
        expect.objectContaining({ method: "POST" })
      );
    });

    await waitFor(() => {
      expect(screen.getByTestId("proposal-status-rejected")).toHaveTextContent("Declined");
      expect(onDecidedMock).toHaveBeenCalledWith("cancel");
    });
  });

  it("renders non-actionable expired status badge when expired", () => {
    render(
      <ToolProposalCard
        sessionId="sess-123"
        executionId="exec-456"
        toolName="createTask"
        status="EXPIRED"
        proposal={{
          summary: "Create task",
          fields: [],
        }}
      />
    );

    expect(screen.getByTestId("proposal-status-expired")).toHaveTextContent("Expired");
    expect(screen.queryByTestId("proposal-approve-btn")).not.toBeInTheDocument();
    expect(screen.queryByTestId("proposal-reject-btn")).not.toBeInTheDocument();
  });
});
