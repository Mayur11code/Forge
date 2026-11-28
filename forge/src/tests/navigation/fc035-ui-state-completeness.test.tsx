/**
 * @jest-environment jsdom
 */

// src/tests/navigation/fc035-ui-state-completeness.test.tsx
/**
 * FC-035: Component State Completeness Verification Suite
 * Verifies Loading skeletons, EmptyState (with RBAC permission gates),
 * Error Boundary, and Not-Found error presentations.
 */

import React from "react";
import "@testing-library/jest-dom";
import { render, screen, fireEvent } from "@testing-library/react";
import { FolderGit2 } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  Skeleton,
  PageHeaderSkeleton,
  TableSkeleton,
  CardGridSkeleton,
} from "@/components/ui/Skeletons";
import OrgErrorBoundary from "@/app/org/[orgId]/error";
import OrgNotFound from "@/app/org/[orgId]/not-found";

describe("FC-035: Component State Completeness", () => {
  describe("EmptyState Component", () => {
    it("renders title, description, and icon cleanly", () => {
      render(
        <EmptyState
          icon={FolderGit2}
          title="No projects found"
          description="Create your first project to get started with task planning."
        />
      );

      expect(screen.getByTestId("empty-state")).toBeInTheDocument();
      expect(screen.getByText("No projects found")).toBeInTheDocument();
      expect(
        screen.getByText("Create your first project to get started with task planning.")
      ).toBeInTheDocument();
    });

    it("renders primary action when permission is true or undefined", () => {
      const handleAction = jest.fn();
      render(
        <EmptyState
          title="No workflows found"
          description="Deploy your first workflow."
          action={{
            label: "Create Workflow",
            onClick: handleAction,
            permission: true,
          }}
        />
      );

      const actionBtn = screen.getByRole("button", { name: /create workflow/i });
      expect(actionBtn).toBeInTheDocument();
      fireEvent.click(actionBtn);
      expect(handleAction).toHaveBeenCalledTimes(1);
    });

    it("suppresses primary action when permission is false (RBAC enforcement)", () => {
      render(
        <EmptyState
          title="No workflows found"
          description="Deploy your first workflow."
          action={{
            label: "Create Workflow",
            href: "/org/org_1/workflows/new",
            permission: false, // User lacks admin/write role
          }}
        />
      );

      expect(screen.queryByText(/create workflow/i)).not.toBeInTheDocument();
    });

    it("renders secondary action alongside primary action", () => {
      render(
        <EmptyState
          title="No tasks match filters"
          description="Try broadening your search query."
          action={{
            label: "Clear Filters",
            onClick: jest.fn(),
          }}
          secondaryAction={{
            label: "View All Tasks",
            href: "/org/org_1/tasks",
          }}
        />
      );

      expect(screen.getByRole("button", { name: /clear filters/i })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /view all tasks/i })).toHaveAttribute(
        "href",
        "/org/org_1/tasks"
      );
    });
  });

  describe("Skeleton Primitives", () => {
    it("renders basic Skeleton with pulse styling", () => {
      const { container } = render(<Skeleton className="h-6 w-32" />);
      const skeletonEl = container.firstChild as HTMLElement;
      expect(skeletonEl).toHaveClass("animate-pulse");
      expect(skeletonEl).toHaveClass("h-6");
      expect(skeletonEl).toHaveClass("w-32");
    });

    it("renders PageHeaderSkeleton with optional button", () => {
      const { rerender, container } = render(<PageHeaderSkeleton hasButton={true} />);
      // Should have 3 skeleton elements: title, subtitle, button
      expect(container.querySelectorAll(".animate-pulse").length).toBe(3);

      rerender(<PageHeaderSkeleton hasButton={false} />);
      expect(container.querySelectorAll(".animate-pulse").length).toBe(2);
    });

    it("renders TableSkeleton with specified rows and cols", () => {
      const { container } = render(<TableSkeleton rows={3} cols={4} />);
      // 4 header skeletons + 3 * 4 row skeletons = 16 skeletons
      const skeletons = container.querySelectorAll(".animate-pulse");
      expect(skeletons.length).toBe(16);
    });

    it("renders CardGridSkeleton with specified count", () => {
      const { container } = render(<CardGridSkeleton count={4} />);
      // 4 cards each containing header, content, footer skeletons
      const cards = container.querySelectorAll(".rounded-2xl.border");
      expect(cards.length).toBe(4);
    });
  });

  describe("OrgErrorBoundary", () => {
    it("renders workspace error message and reset button without leaking stack trace", () => {
      const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
      const resetMock = jest.fn();
      const mockError = new Error("Database network blip");

      render(<OrgErrorBoundary error={mockError} reset={resetMock} />);

      expect(screen.getByText("Workspace Error Encountered")).toBeInTheDocument();
      expect(
        screen.getByText(
          "An unexpected error occurred while loading this workspace view. No data was corrupted."
        )
      ).toBeInTheDocument();
      // Verifies internal error stack message is NOT rendered to users
      expect(screen.queryByText("Database network blip")).not.toBeInTheDocument();

      // Trigger reset retry
      const retryBtn = screen.getByRole("button", { name: /try again/i });
      fireEvent.click(retryBtn);
      expect(resetMock).toHaveBeenCalledTimes(1);

      consoleErrorSpy.mockRestore();
    });

    it("displays error digest reference when available for telemetry tracking", () => {
      const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
      const errorWithDigest = Object.assign(new Error("Internal fault"), {
        digest: "DIGEST_XYZ_123",
      });

      render(<OrgErrorBoundary error={errorWithDigest} reset={jest.fn()} />);

      expect(screen.getByText("DIGEST_XYZ_123")).toBeInTheDocument();
      consoleErrorSpy.mockRestore();
    });
  });

  describe("OrgNotFound", () => {
    it("renders tenant-safe 404 presentation with safe navigation links", () => {
      render(<OrgNotFound />);

      expect(screen.getByText("404 · Resource Not Found")).toBeInTheDocument();
      expect(screen.getByText("Workspace Resource Unavailable")).toBeInTheDocument();
      expect(
        screen.getByText(
          "The requested organization, project, task, or workflow does not exist or you do not have permission to view it."
        )
      ).toBeInTheDocument();

      const selectOrgLink = screen.getByRole("link", { name: /select workspace/i });
      expect(selectOrgLink).toHaveAttribute("href", "/select-org");

      const homeLink = screen.getByRole("link", { name: /return home/i });
      expect(homeLink).toHaveAttribute("href", "/");
    });
  });
});
