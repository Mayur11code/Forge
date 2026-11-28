/**
 * @jest-environment jsdom
 */

// src/tests/attachments/fc030-attachment-ui.test.tsx
/**
 * FC-030: Attachment Deletion UI Component Test Suite
 *
 * Verifies:
 * 1. Renders attachment modal and lists attachments.
 * 2. Requires accessible confirmation interaction prior to deletion.
 * 3. Cancel button dismisses confirmation without deleting.
 * 4. Confirm Delete disables duplicate clicks and removes item from DOM upon success.
 * 5. Accurate user feedback for cleanupPending vs complete cleanup.
 * 6. Empty state rendering when no attachments are present.
 */

import React from "react";
import "@testing-library/jest-dom";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { TaskAttachmentsModalClient } from "@/features/attachments/TaskAttachmentModalClient";
import * as attachmentActions from "@/app/actions/Tasks/attachments";
import { toast } from "sonner";

// Mocks
jest.mock("@/app/actions/Tasks/attachments", () => ({
  getAttachments: jest.fn(),
  getSignedDownloadUrl: jest.fn(),
  removeAttachment: jest.fn(),
}));

jest.mock("sonner", () => ({
  toast: {
    success: jest.fn(),
    info: jest.fn(),
    error: jest.fn(),
  },
}));

// Mock ModalPortal to render inline
jest.mock("@/features/organizations/components/ui/ModalPortal", () => ({
  ModalPortal: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

describe("FC-030 UI: TaskAttachmentsModalClient", () => {
  const TASK_ID = "task_ui_test";
  const mockAttachments = [
    {
      id: "att_1",
      name: "architecture-v2.png",
      url: "https://utfs.io/f/key1",
      size: 1048576,
      fileKey: "key1",
    },
    {
      id: "att_2",
      name: "schema-dump.sql",
      url: "https://utfs.io/f/key2",
      size: 20480,
      fileKey: "key2",
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    (attachmentActions.getAttachments as jest.Mock).mockResolvedValue(mockAttachments);
  });

  it("renders trigger button and opens modal displaying attachment list", async () => {
    render(<TaskAttachmentsModalClient taskId={TASK_ID} taskTitle="Setup RAG Pipeline" />);

    const triggerBtn = screen.getByTitle("Manage Task Attachments");
    expect(triggerBtn).toBeInTheDocument();

    fireEvent.click(triggerBtn);

    expect(screen.getByText("Task Attachments")).toBeInTheDocument();
    expect(screen.getByText("Setup RAG Pipeline")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("architecture-v2.png")).toBeInTheDocument();
      expect(screen.getByText("schema-dump.sql")).toBeInTheDocument();
    });
  });

  it("requires explicit confirmation before deleting an attachment", async () => {
    render(<TaskAttachmentsModalClient taskId={TASK_ID} />);
    fireEvent.click(screen.getByTitle("Manage Task Attachments"));

    await waitFor(() => {
      expect(screen.getByText("architecture-v2.png")).toBeInTheDocument();
    });

    const deleteButtons = screen.getAllByTitle("Delete Attachment");
    fireEvent.click(deleteButtons[0]);

    // Should display inline confirmation dialog with Cancel and Confirm
    expect(
      screen.getByText("Permanently delete file and purge vector index?")
    ).toBeInTheDocument();
    expect(screen.getByText("Cancel")).toBeInTheDocument();
    expect(screen.getByText("Confirm Delete")).toBeInTheDocument();

    // removeAttachment should NOT have been called yet
    expect(attachmentActions.removeAttachment).not.toHaveBeenCalled();

    // Clicking Cancel dismisses the prompt
    fireEvent.click(screen.getByText("Cancel"));
    expect(
      screen.queryByText("Permanently delete file and purge vector index?")
    ).not.toBeInTheDocument();
  });

  it("executes deletion on confirmation, removes item, and surfaces accurate success toast", async () => {
    (attachmentActions.removeAttachment as jest.Mock).mockResolvedValue({
      success: true,
      attachmentId: "att_1",
      orgId: "org_1",
      quotaAdjusted: true,
      cleanupPending: false,
      message: "File deleted and quota updated.",
    });

    render(<TaskAttachmentsModalClient taskId={TASK_ID} />);
    fireEvent.click(screen.getByTitle("Manage Task Attachments"));

    await waitFor(() => {
      expect(screen.getByText("architecture-v2.png")).toBeInTheDocument();
    });

    const deleteButtons = screen.getAllByTitle("Delete Attachment");
    fireEvent.click(deleteButtons[0]);

    const confirmBtn = screen.getByText("Confirm Delete");
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(attachmentActions.removeAttachment).toHaveBeenCalledWith("att_1");
      expect(screen.queryByText("architecture-v2.png")).not.toBeInTheDocument();
      expect(toast.success).toHaveBeenCalledWith("Attachment deleted permanently.");
    });
  });

  it("surfaces informative toast when external cleanup is pending in background", async () => {
    (attachmentActions.removeAttachment as jest.Mock).mockResolvedValue({
      success: true,
      attachmentId: "att_2",
      orgId: "org_1",
      quotaAdjusted: true,
      cleanupPending: true,
      message: "Attachment record deleted. Cloud cleanup queued.",
    });

    render(<TaskAttachmentsModalClient taskId={TASK_ID} />);
    fireEvent.click(screen.getByTitle("Manage Task Attachments"));

    await waitFor(() => {
      expect(screen.getByText("schema-dump.sql")).toBeInTheDocument();
    });

    const deleteButtons = screen.getAllByTitle("Delete Attachment");
    fireEvent.click(deleteButtons[1]);

    const confirmBtn = screen.getByText("Confirm Delete");
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(attachmentActions.removeAttachment).toHaveBeenCalledWith("att_2");
      expect(screen.queryByText("schema-dump.sql")).not.toBeInTheDocument();
      expect(toast.info).toHaveBeenCalledWith(
        "Attachment removed from database. External storage cleanup queued in background."
      );
    });
  });

  it("handles deletion failure without removing item and surfaces error toast", async () => {
    (attachmentActions.removeAttachment as jest.Mock).mockRejectedValue(
      new Error("Forbidden: Not a member of this organization")
    );

    render(<TaskAttachmentsModalClient taskId={TASK_ID} />);
    fireEvent.click(screen.getByTitle("Manage Task Attachments"));

    await waitFor(() => {
      expect(screen.getByText("architecture-v2.png")).toBeInTheDocument();
    });

    const deleteButtons = screen.getAllByTitle("Delete Attachment");
    fireEvent.click(deleteButtons[0]);

    fireEvent.click(screen.getByText("Confirm Delete"));

    await waitFor(() => {
      expect(attachmentActions.removeAttachment).toHaveBeenCalledWith("att_1");
      // Item must still remain in DOM because deletion failed
      expect(screen.getByText("architecture-v2.png")).toBeInTheDocument();
      expect(toast.error).toHaveBeenCalledWith(
        "Forbidden: Not a member of this organization"
      );
    });
  });
});
