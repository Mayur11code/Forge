/**
 * @jest-environment jsdom
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * FC-025 — Step Timeline & Input/Output Inspector Drawer Test Suite
 *
 * Verifies:
 * 1. Deep secret redaction in displayed JSON and clipboard export (`redactSecretsDeep`).
 * 2. StepInspectorDrawer rendering of execution timing, attempts, resolved inputs, outputs, errors.
 * 3. Modal open/close lifecycle (Escape key, close button).
 * 4. Operator Retry controls in drawer (disabled for irreversible steps until confirmed).
 */

import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import StepInspectorDrawer, {
  redactSecretsDeep,
  type StepRunDetail,
} from "@/features/organizations/components/workflow/StepInspectorDrawer";

describe("FC-025 — Step Inspector & Secret Redaction", () => {
  describe("redactSecretsDeep", () => {
    it("deeply redacts sensitive keys in nested objects and arrays", () => {
      const sensitivePayload = {
        taskId: "task_123",
        title: "Deploy payment gateway",
        apiKey: "sk_live_998877665544",
        secretToken: "ghp_abcdef123456",
        config: {
          authorization: "Bearer eyJhbGciOi...",
          nested: {
            password: "super_secret_password",
            privateKey: "-----BEGIN RSA PRIVATE KEY-----",
            safeField: "safe_value",
          },
          arrayData: [
            { cookie: "session_token_xyz", user: "john_doe" },
            { apiSecret: "sec_112233", count: 42 },
          ],
        },
      };

      const redacted = redactSecretsDeep(sensitivePayload) as any;

      expect(redacted.taskId).toBe("task_123");
      expect(redacted.title).toBe("Deploy payment gateway");
      expect(redacted.apiKey).toBe("[REDACTED_SECRET]");
      expect(redacted.secretToken).toBe("[REDACTED_SECRET]");
      expect(redacted.config.authorization).toBe("[REDACTED_SECRET]");
      expect(redacted.config.nested.password).toBe("[REDACTED_SECRET]");
      expect(redacted.config.nested.privateKey).toBe("[REDACTED_SECRET]");
      expect(redacted.config.nested.safeField).toBe("safe_value");
      expect(redacted.config.arrayData[0].cookie).toBe("[REDACTED_SECRET]");
      expect(redacted.config.arrayData[0].user).toBe("john_doe");
      expect(redacted.config.arrayData[1].apiSecret).toBe("[REDACTED_SECRET]");
      expect(redacted.config.arrayData[1].count).toBe(42);
    });

    it("handles primitives, null, and undefined safely", () => {
      expect(redactSecretsDeep(null)).toBeNull();
      expect(redactSecretsDeep(undefined)).toBeUndefined();
      expect(redactSecretsDeep("plain_string")).toBe("plain_string");
      expect(redactSecretsDeep(12345)).toBe(12345);
      expect(redactSecretsDeep(true)).toBe(true);
    });
  });

  describe("StepInspectorDrawer Component", () => {
    const mockStep: StepRunDetail = {
      id: "sr_001",
      stepId: "step_charge_card",
      status: "FAILED",
      label: "Charge Customer Card",
      actionId: "payment.charge",
      kind: "ACTION",
      attempts: 2,
      compensationAttempts: 0,
      inputs: {
        amount: 5000,
        currency: "USD",
        apiKey: "sk_test_secret_key_123",
      },
      outputs: null,
      error: "Error: Card declined (insufficient_funds)",
      startedAt: "2026-11-28T10:00:00.000Z",
      completedAt: "2026-11-28T10:00:02.500Z",
      durationMs: 2500,
    };

    it("renders step identity, execution timing, and error details", () => {
      render(
        <StepInspectorDrawer
          isOpen={true}
          onClose={jest.fn()}
          step={mockStep}
        />
      );

      expect(screen.getByTestId("step-inspector-drawer")).toBeInTheDocument();
      expect(screen.getByText("Charge Customer Card")).toBeInTheDocument();
      expect(screen.getByText(/Node ID: step_charge_card/)).toBeInTheDocument();
      expect(screen.getByText("2s")).toBeInTheDocument();
      expect(screen.getByText("2")).toBeInTheDocument(); // Forward attempts
      expect(screen.getByTestId("step-error-banner")).toBeInTheDocument();
      expect(screen.getByText(/Card declined/)).toBeInTheDocument();
    });

    it("redacts secrets inside inputs payload in rendered drawer", () => {
      render(
        <StepInspectorDrawer
          isOpen={true}
          onClose={jest.fn()}
          step={mockStep}
        />
      );

      // apiKey should be redacted in the rendered output
      expect(screen.queryByText("sk_test_secret_key_123")).not.toBeInTheDocument();
      expect(screen.getByText(/\[REDACTED_SECRET\]/)).toBeInTheDocument();
      expect(screen.getByText(/amount/)).toBeInTheDocument();
    });

    it("does not render when isOpen is false", () => {
      const { container } = render(
        <StepInspectorDrawer
          isOpen={false}
          onClose={jest.fn()}
          step={mockStep}
        />
      );

      expect(container).toBeEmptyDOMElement();
    });

    it("calls onClose when close button or Escape key is pressed", () => {
      const onClose = jest.fn();
      render(
        <StepInspectorDrawer
          isOpen={true}
          onClose={onClose}
          step={mockStep}
        />
      );

      const closeButton = screen.getByTestId("close-inspector-button");
      fireEvent.click(closeButton);
      expect(onClose).toHaveBeenCalledTimes(1);

      fireEvent.keyDown(window, { key: "Escape" });
      expect(onClose).toHaveBeenCalledTimes(2);
    });

    it("enforces confirmation for irreversible steps before enabling retry", () => {
      const onRetry = jest.fn();
      const irreversibleStep: StepRunDetail = {
        ...mockStep,
        actionId: "email.send",
        label: "Send Welcome Email",
      };

      render(
        <StepInspectorDrawer
          isOpen={true}
          onClose={jest.fn()}
          step={irreversibleStep}
          canRetry={true}
          onRetry={onRetry}
        />
      );

      // Warning should be present
      expect(screen.getByText("External Side-Effect Warning")).toBeInTheDocument();

      const retryBtn = screen.getByTestId("retry-step-button");
      expect(retryBtn).toBeDisabled();

      // Check confirmation checkbox
      const checkbox = screen.getByRole("checkbox");
      fireEvent.click(checkbox);

      expect(retryBtn).not.toBeDisabled();
      fireEvent.click(retryBtn);
      expect(onRetry).toHaveBeenCalledWith("step_charge_card", true);
    });
  });
});
