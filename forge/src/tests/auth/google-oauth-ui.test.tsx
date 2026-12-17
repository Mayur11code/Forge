/** @jest-environment jsdom */

import "@testing-library/jest-dom";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const mockSignIn = jest.fn();

jest.mock("next-auth/react", () => ({
  signIn: (...args: unknown[]) => mockSignIn(...args),
}));

jest.mock("@/app/actions/user/registerUser", () => ({
  registerUser: jest.fn(),
}));

import { GoogleOAuthButton } from "@/components/auth/GoogleOAuthButton";
import { LoginFormComponent } from "@/app/login/login-form";
import { SignupFormComponent } from "@/app/signup/signup-form";

describe("Google OAuth UI components", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSignIn.mockResolvedValue(undefined);
  });

  describe("GoogleOAuthButton", () => {
    it("renders and triggers Google signIn with safe relative callbackUrl", async () => {
      render(<GoogleOAuthButton callbackUrl="/invite/tok_123" />);

      const button = screen.getByRole("button", { name: /continue with google/i });
      fireEvent.click(button);

      await waitFor(() => {
        expect(mockSignIn).toHaveBeenCalledWith("google", {
          callbackUrl: "/invite/tok_123",
        });
      });
    });

    it("sanitizes unsafe off-origin callbackUrl to /router", async () => {
      render(<GoogleOAuthButton callbackUrl="https://evil.example.com/steal" />);

      fireEvent.click(
        screen.getByRole("button", { name: /continue with google/i })
      );

      await waitFor(() => {
        expect(mockSignIn).toHaveBeenCalledWith("google", {
          callbackUrl: "/router",
        });
      });
    });
  });

  describe("LoginFormComponent", () => {
    it("displays mapped Auth.js OAuthAccountNotLinked error message", () => {
      render(<LoginFormComponent error="OAuthAccountNotLinked" />);
      expect(
        screen.getByText(/an account with this email already exists using a password/i)
      ).toBeInTheDocument();
    });

    it("maps AccessDenied, Configuration, and unknown errors on mount", () => {
      const { unmount } = render(<LoginFormComponent error="AccessDenied" />);
      expect(
        screen.getByText(/google sign-in was denied or your google email address is not verified/i)
      ).toBeInTheDocument();
      unmount();

      const configView = render(<LoginFormComponent error="Configuration" />);
      expect(
        screen.getByText(/google oauth is not configured on this server yet/i)
      ).toBeInTheDocument();
      configView.unmount();

      render(<LoginFormComponent error="UnexpectedWeirdCode" />);
      expect(
        screen.getByText(/authentication failed\. please try again\./i)
      ).toBeInTheDocument();
    });

    it("starts Google OAuth flow with provided callbackUrl", async () => {
      render(<LoginFormComponent callbackUrl="/org/acme/dashboard" />);

      fireEvent.click(
        screen.getByRole("button", { name: /continue with google/i })
      );

      await waitFor(() => {
        expect(mockSignIn).toHaveBeenCalledWith("google", {
          callbackUrl: "/org/acme/dashboard",
        });
      });
    });
  });

  describe("SignupFormComponent", () => {
    it("forwards inviteToken as /invite/<token> callbackUrl to Google OAuth", async () => {
      render(<SignupFormComponent inviteToken="inv_token_99" />);

      fireEvent.click(
        screen.getByRole("button", { name: /continue with google/i })
      );

      await waitFor(() => {
        expect(mockSignIn).toHaveBeenCalledWith("google", {
          callbackUrl: "/invite/inv_token_99",
        });
      });
    });
  });
});
