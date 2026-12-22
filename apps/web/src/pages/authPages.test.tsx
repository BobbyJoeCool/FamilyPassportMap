/** Verifies auth pages behavior in isolation. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { jsonResponse, makePerson, mockFetch } from "../test/api";

vi.mock("../navigation",
  /**
   * Supplies a local test replacement for the imported module.
   * @returns the mock module exports used by this suite.
   */
  () => ({ loadPage: vi.fn() }));
const { loadPage } = await import("../navigation");
const { WelcomePage } = await import("./WelcomePage");
const { PrivacyPage } = await import("./PrivacyPage");

/** Prepares independent fixture state before each case. */
beforeEach(() => {
  vi.mocked(loadPage).mockClear();
});

/** Groups checks for welcomePage. */
describe("WelcomePage", () => {
  /** Verifies that the page prefills the name from the sign-in provider. */
  it("prefills the name from the sign-in provider", () => {
    render(<WelcomePage suggestedName="Alice Smith" />);
    expect(screen.getByLabelText("Your name")).toHaveValue("Alice Smith");
  });

  /** Verifies that the page starts empty when the account has no name (a passkey account). */
  it("starts empty when the account has no name (a passkey account)", () => {
    render(<WelcomePage suggestedName="" />);
    expect(screen.getByLabelText("Your name")).toHaveValue("");
  });

  /** Verifies that the page needs a name and a chosen color before saving. */
  it("needs a name and a chosen color before saving", async () => {
    const { calls } = mockFetch({});
    render(<WelcomePage suggestedName="" />);
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText("Name is required.")).toBeInTheDocument();
    expect(screen.getByText("Please choose a color.")).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  /** Verifies that the page creates the Primary Person, then loads the US map. */
  it("creates the Primary Person, then loads the US map", async () => {
    const { calls } = mockFetch({ "POST /api/me/primary-person": jsonResponse(201, makePerson({ isPrimary: true })) });
    render(<WelcomePage suggestedName=" Alice " />);
    fireEvent.change(screen.getByLabelText("Your color"), { target: { value: "#ff8800" } });
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(
      /**
       * Retries until the expected render or request is observable.
       * @returns the output passed back to the caller.
       */
      () => expect(loadPage).toHaveBeenCalledWith("/us/map"));
    expect(calls[0].body).toEqual({ name: "Alice", colorHex: "#ff8800" });
  });

  /** Verifies that the page still continues when welcome was already finished in another tab (409). */
  it("still continues when welcome was already finished in another tab (409)", async () => {
    mockFetch({ "POST /api/me/primary-person": jsonResponse(409, { error: "You already have a Primary Person." }) });
    render(<WelcomePage suggestedName="Alice" />);
    fireEvent.change(screen.getByLabelText("Your color"), { target: { value: "#ff8800" } });
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(
      /**
       * Retries until the expected render or request is observable.
       * @returns the output passed back to the caller.
       */
      () => expect(loadPage).toHaveBeenCalledWith("/us/map"));
  });

  /** Verifies that the page shows the server's error and stays on the form. */
  it("shows the server's error and stays on the form", async () => {
    mockFetch({ "POST /api/me/primary-person": jsonResponse(400, { error: "Must be a hex color like #3366CC" }) });
    render(<WelcomePage suggestedName="Alice" />);
    fireEvent.change(screen.getByLabelText("Your color"), { target: { value: "#ff8800" } });
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Must be a hex color like #3366CC");
    expect(loadPage).not.toHaveBeenCalled();
  });

  /** Exercises this case — can sign out from the welcome step. */
  it("can sign out from the welcome step", async () => {
    mockFetch({ "POST /api/auth/signout": jsonResponse(204) });
    render(<WelcomePage suggestedName="Alice" />);
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(
      /**
       * Retries until the expected render or request is observable.
       * @returns the output passed back to the caller.
       */
      () => expect(loadPage).toHaveBeenCalledWith("/signin"));
  });
});

/** Groups checks for privacyPage. */
describe("PrivacyPage", () => {
  /** Verifies that the page covers what's stored, who sees it, photos, signing in and deleting. */
  it("covers what's stored, who sees it, photos, signing in and deleting", () => {
    render(<PrivacyPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Privacy" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 }).map(
      /**
       * Builds the representation for each entry.
       * @param h - the required security header name.
       * @returns the converted record or lookup entry.
       */
      (h) => h.textContent)).toEqual([
      "What we store",
      "Who can see it",
      "Photos",
      "Signing in",
      "Deleting your data",
    ]);
  });
});
