/**
 * @jest-environment jsdom
 */

// src/tests/notifications/fc032-popover-ui.test.tsx
/**
 * FC-032 UI: NotificationPopover & NotificationPreferencesModal Component Tests
 */

import React from "react";
import "@testing-library/jest-dom";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { NotificationPopover } from "@/features/notifications/components/NotificationPopover";
import * as notifActions from "@/app/actions/notifications";
import { toast } from "sonner";

// Mock next/navigation useRouter
const mockPush = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

jest.mock("sonner", () => ({
  toast: {
    success: jest.fn(),
    info: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock("@/app/actions/notifications", () => ({
  getNotificationsAction: jest.fn(),
  getUnreadNotificationCountAction: jest.fn(),
  markNotificationReadAction: jest.fn(),
  markAllNotificationsReadAction: jest.fn(),
  getNotificationPreferencesAction: jest.fn(),
  updateNotificationPreferencesAction: jest.fn(),
}));

describe("FC-032 UI: NotificationPopover & Preferences", () => {
  const ORG_ID = "org_notif_ui_test";
  const mockNotifications = [
    {
      id: "notif_1",
      type: "TASK_ASSIGNED",
      title: "New Task Assigned",
      body: 'You have been assigned to task "Implement RAG Filters".',
      isRead: false,
      actionUrl: "/org/test/projects/p1/tasks/t1",
      createdAt: new Date().toISOString(),
    },
    {
      id: "notif_2",
      type: "WORKFLOW_FAILED",
      title: "Workflow Run Failed",
      body: 'Workflow "Checkout Pipeline" failed at step 2.',
      isRead: true,
      actionUrl: "/org/test/runs/r2",
      createdAt: new Date().toISOString(),
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    (notifActions.getUnreadNotificationCountAction as jest.Mock).mockResolvedValue(1);
    (notifActions.getNotificationsAction as jest.Mock).mockResolvedValue(mockNotifications);
    (notifActions.getNotificationPreferencesAction as jest.Mock).mockResolvedValue({
      orgId: ORG_ID,
      userId: "user_test",
      taskAssigned: true,
      workflowSuccess: true,
      workflowFailed: true,
      emailEnabled: false,
    });
  });

  it("renders notification bell and displays unread badge", async () => {
    render(<NotificationPopover orgId={ORG_ID} />);

    const bellBtn = screen.getByLabelText("Open notifications");
    expect(bellBtn).toBeInTheDocument();

    await waitFor(() => {
      const badge = screen.getByTestId("unread-badge");
      expect(badge).toBeInTheDocument();
      expect(badge).toHaveTextContent("1");
    });
  });

  it("opens popover, lists notifications, and supports marking single notification read", async () => {
    (notifActions.markNotificationReadAction as jest.Mock).mockResolvedValue({ success: true, count: 1 });

    render(<NotificationPopover orgId={ORG_ID} />);

    fireEvent.click(screen.getByLabelText("Open notifications"));

    await waitFor(() => {
      expect(screen.getByText("New Task Assigned")).toBeInTheDocument();
      expect(screen.getByText("Workflow Run Failed")).toBeInTheDocument();
    });

    const markReadBtn = screen.getByLabelText("Mark notification read");
    fireEvent.click(markReadBtn);

    await waitFor(() => {
      expect(notifActions.markNotificationReadAction).toHaveBeenCalledWith({
        orgId: ORG_ID,
        notificationId: "notif_1",
      });
    });
  });

  it("marks all notifications as read when clicking Mark all read", async () => {
    (notifActions.markAllNotificationsReadAction as jest.Mock).mockResolvedValue({ success: true, count: 1 });

    render(<NotificationPopover orgId={ORG_ID} />);
    fireEvent.click(screen.getByLabelText("Open notifications"));

    await waitFor(() => {
      expect(screen.getByText("Mark all read")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Mark all read"));

    await waitFor(() => {
      expect(notifActions.markAllNotificationsReadAction).toHaveBeenCalledWith({
        orgId: ORG_ID,
      });
      expect(toast.success).toHaveBeenCalledWith("All notifications marked as read.");
    });
  });

  it("opens preferences modal, displays deferred email status, and updates preferences", async () => {
    (notifActions.updateNotificationPreferencesAction as jest.Mock).mockResolvedValue({
      id: "pref_1",
      orgId: ORG_ID,
      userId: "user_test",
      taskAssigned: false,
      workflowSuccess: true,
      workflowFailed: true,
      emailEnabled: false,
    });

    render(<NotificationPopover orgId={ORG_ID} />);
    fireEvent.click(screen.getByLabelText("Open notifications"));

    await waitFor(() => {
      expect(screen.getByTitle("Delivery preferences")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle("Delivery preferences"));

    // Verify Preferences Modal renders
    expect(screen.getByText("Delivery Preferences")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Task Assignment")).toBeInTheDocument();
      expect(screen.getByText("Workflow Completion")).toBeInTheDocument();
      expect(screen.getByText("Workflow Failure & Intervention")).toBeInTheDocument();
      expect(screen.getByText("DEFERRED")).toBeInTheDocument();
      expect(screen.getByText(/Domain verification deferred per owner acceptance/)).toBeInTheDocument();
    });

    // Click Save Preferences
    fireEvent.click(screen.getByText("Save Preferences"));

    await waitFor(() => {
      expect(notifActions.updateNotificationPreferencesAction).toHaveBeenCalled();
      expect(toast.success).toHaveBeenCalledWith("Notification preferences updated.");
    });
  });

  it("navigates to actionUrl and marks as read when clicking notification card", async () => {
    (notifActions.markNotificationReadAction as jest.Mock).mockResolvedValue({ success: true, count: 1 });

    render(<NotificationPopover orgId={ORG_ID} />);
    fireEvent.click(screen.getByLabelText("Open notifications"));

    await waitFor(() => {
      expect(screen.getByText("New Task Assigned")).toBeInTheDocument();
    });

    // Click the notification card
    fireEvent.click(screen.getByText("New Task Assigned"));

    await waitFor(() => {
      expect(notifActions.markNotificationReadAction).toHaveBeenCalledWith({
        orgId: ORG_ID,
        notificationId: "notif_1",
      });
      expect(mockPush).toHaveBeenCalledWith("/org/test/projects/p1/tasks/t1");
    });
  });
});
