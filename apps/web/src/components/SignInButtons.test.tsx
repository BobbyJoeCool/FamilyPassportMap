/** Verifies sign in buttons behavior in isolation. */
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PROVIDERS } from "@familypassportmap/shared";
import { PasskeyButton, ProviderButton } from "./SignInButtons";

/** Groups checks for providerButton. */
describe("ProviderButton", () => {
  /** Verifies that the component is a link named only by its text, with the provider's logo hidden from screen readers. */
  it("is a link named only by its text, with the provider's logo hidden from screen readers", () => {
    // Every provider: the logo mustn't add words like "Google logo" to the link's name.
    for (const provider of PROVIDERS) {
      const { container, unmount } = render(
        <ProviderButton provider={provider} href={`/api/auth/${provider}`}>
          Continue with {provider}
        </ProviderButton>,
      );
      const link = screen.getByRole("link", { name: `Continue with ${provider}` });
      expect(link).toHaveAttribute("href", `/api/auth/${provider}`);
      expect(container.querySelector("[aria-hidden='true']")).not.toBeNull();
      unmount();
    }
  });

  /** Verifies that the component gives each provider its own colors. */
  it("gives each provider its own colors", () => {
    // Rendered one at a time; the class lists must all differ.
    const classes = PROVIDERS.map(
      /**
       * Builds the representation for each entry.
       * @param provider - the configured sign-in provider.
       * @returns the converted record or lookup entry.
       */
      (provider) => {
      const { unmount } = render(
        <ProviderButton provider={provider} href="#">
          x
        </ProviderButton>,
      );
      const className = screen.getByRole("link").className;
      unmount();
      return className;
    });
    expect(new Set(classes).size).toBe(PROVIDERS.length);
  });

  /** Verifies that the component shows Google's G with a dark-mode copy. */
  it("shows Google's G with a dark-mode copy", () => {
    const { container } = render(
      <ProviderButton provider="google" href="#">
        Continue with Google
      </ProviderButton>,
    );
    expect(container.querySelector("source[media='(prefers-color-scheme: dark)']")).not.toBeNull();
    expect(container.querySelector("img")).toHaveAttribute("alt", "");
  });
});

/** Groups checks for passkeyButton. */
describe("PasskeyButton", () => {
  /** Verifies that the component is a button named by its text that runs its click handler. */
  it("is a button named by its text that runs its click handler", async () => {
    const onClick = vi.fn();
    render(<PasskeyButton onClick={onClick}>Sign in with a passkey</PasskeyButton>);
    const button = screen.getByRole("button", { name: "Sign in with a passkey" });
    expect(button).toHaveAttribute("type", "button");
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  /** Verifies that the component does nothing while disabled. */
  it("does nothing while disabled", async () => {
    const onClick = vi.fn();
    render(
      <PasskeyButton disabled onClick={onClick}>
        Sign in with a passkey
      </PasskeyButton>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Sign in with a passkey" }));
    expect(onClick).not.toHaveBeenCalled();
  });
});
