/** Covers sign-in, passkey, and sign-in method management screens. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { jsonResponse, mockFetch } from "../test/api";

// The sign-in page and the Sign-in methods page. Full page loads, passkey support and the browser's
// passkey prompt are replaced: jsdom has none of them.

vi.mock("../navigation",
  /**
   * Supplies a local test replacement for the imported module.
   * @returns the mock module exports used by this suite.
   */
  () => ({ loadPage: vi.fn() }));
vi.mock("../passkeySupport",
  /**
   * Supplies a local test replacement for the imported module.
   * @param importOriginal - loads the original module for the parts the test keeps.
   * @returns the mock module exports used by this suite.
   */
  async (importOriginal) => ({
  ...(await importOriginal<typeof import("../passkeySupport")>()),
  canUsePasskeys: vi.fn(/** Returns the deterministic value used by the test. @returns whether the condition is met. */ () => true),
}));
vi.mock("@simplewebauthn/browser", /** Supplies a local test replacement for the imported module. @returns the mock module exports used by this suite. */ () => ({
  startAuthentication: vi.fn(
    /**
     * Returns the deterministic value used by the test.
     * @returns the structured result with the fields used by the caller.
     */
    async () => ({ id: "cred" })),
  startRegistration: vi.fn(
    /**
     * Returns the deterministic value used by the test.
     * @returns the structured result with the fields used by the caller.
     */
    async () => ({ id: "new-cred" })),
  /**
   * Reports WebAuthn support so tests can exercise the passkey controls.
   * @returns whether the condition is met.
   */
  browserSupportsWebAuthn: () => true,
}));

const { loadPage } = await import("../navigation");
const { canUsePasskeys } = await import("../passkeySupport");
const { startAuthentication } = await import("@simplewebauthn/browser");
const { SignInPage } = await import("./SignInPage");
const { SignInMethodsPage } = await import("./SignInMethodsPage");

const ALL_METHODS = { providers: ["microsoft", "google", "github"], passkeys: true };

/** Prepares independent fixture state before each case. */
beforeEach(() => {
  vi.mocked(loadPage).mockClear();
  vi.mocked(canUsePasskeys).mockReturnValue(true);
});

/**
 * Renders a page at a URL inside a router.
 * @param page - the page element.
 * @param url - the starting URL.
 */
function renderAt(page: React.ReactElement, url: string) {
  render(<MemoryRouter initialEntries={[url]}>{page}</MemoryRouter>);
}

/** Groups checks for signInPage. */
describe("SignInPage", () => {
  /** Verifies that the page shows a button for each provider the server has, coming back to the requested page. */
  it("shows a button for each provider the server has, coming back to the requested page", async () => {
    mockFetch({ "GET /api/auth/methods": ALL_METHODS });
    renderAt(<SignInPage />, "/signin?returnTo=%2Fworld%2Flist");
    expect(await screen.findByRole("link", { name: "Continue with Microsoft" })).toHaveAttribute("href", "/api/auth/microsoft?returnTo=%2Fworld%2Flist");
    expect(screen.getByRole("link", { name: "Continue with Google" })).toHaveAttribute("href", "/api/auth/google?returnTo=%2Fworld%2Flist");
    expect(screen.getByRole("link", { name: "Continue with GitHub" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in with a passkey" })).toBeInTheDocument();
  });

  /** Verifies that the page shows only the providers that are set up, and no email field. */
  it("shows only the providers that are set up, and no email field", async () => {
    mockFetch({ "GET /api/auth/methods": { providers: ["google"], passkeys: true } });
    renderAt(<SignInPage />, "/signin");
    expect(await screen.findByRole("link", { name: "Continue with Google" })).toHaveAttribute("href", "/api/auth/google?returnTo=%2Fus%2Fmap");
    expect(screen.queryByRole("link", { name: "Continue with Microsoft" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
  });

  /** Verifies that the page hides passkeys when the browser or page can't use them. */
  it("hides passkeys when the browser or page can't use them", async () => {
    vi.mocked(canUsePasskeys).mockReturnValue(false);
    mockFetch({ "GET /api/auth/methods": ALL_METHODS });
    renderAt(<SignInPage />, "/signin");
    await screen.findByRole("link", { name: "Continue with Microsoft" });
    expect(screen.queryByRole("button", { name: "Sign in with a passkey" })).not.toBeInTheDocument();
  });

  /** Verifies that the page signs in with a passkey. */
  it("signs in with a passkey", async () => {
    const { calls } = mockFetch({
      "GET /api/auth/methods": ALL_METHODS,
      "POST /api/auth/passkey/signin/options": { challenge: "c" },
      "POST /api/auth/passkey/signin/verify": { redirectTo: "/world/map" },
    });
    renderAt(<SignInPage />, "/signin?returnTo=%2Fworld%2Fmap");
    await userEvent.click(await screen.findByRole("button", { name: "Sign in with a passkey" }));
    await waitFor(
      /**
       * Retries until the expected render or request is observable.
       * @returns the output passed back to the caller.
       */
      () => expect(loadPage).toHaveBeenCalledWith("/world/map"));
    expect(calls.at(-1)?.body).toEqual({ response: { id: "cred" }, returnTo: "/world/map" });
  });

  /** Verifies that the page says so when the passkey prompt is closed. */
  it("says so when the passkey prompt is closed", async () => {
    vi.mocked(startAuthentication).mockRejectedValueOnce(Object.assign(new Error("closed"), { name: "NotAllowedError" }));
    mockFetch({ "GET /api/auth/methods": ALL_METHODS, "POST /api/auth/passkey/signin/options": { challenge: "c" } });
    renderAt(<SignInPage />, "/signin");
    await userEvent.click(await screen.findByRole("button", { name: "Sign in with a passkey" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The passkey prompt was closed.");
  });

  /** Verifies that the page creates an account with a new passkey. */
  it("creates an account with a new passkey", async () => {
    mockFetch({
      "GET /api/auth/methods": ALL_METHODS,
      "POST /api/auth/passkey/register/options": { challenge: "c" },
      "POST /api/auth/passkey/register/verify": { redirectTo: "/welcome" },
    });
    renderAt(<SignInPage />, "/signin");
    await userEvent.click(await screen.findByRole("button", { name: "New here? Create an account with a passkey" }));
    await waitFor(
      /**
       * Retries until the expected render or request is observable.
       * @returns the output passed back to the caller.
       */
      () => expect(loadPage).toHaveBeenCalledWith("/welcome"));
  });

  /**
   * Verifies that the page explains error=the supplied value.
   * @param code - the place or authorization code being processed.
   * @param message - the expected UI or API message.
   */
  it.each([
    ["cancelled", "Sign-in was cancelled."],
    ["taken", "That sign-in already belongs to another account."],
    ["something-else", "Sign-in didn't work. Please try again."],
  ])("explains error=%s", async (code, message) => {
    mockFetch({ "GET /api/auth/methods": ALL_METHODS });
    renderAt(<SignInPage />, `/signin?error=${code}`);
    expect(screen.getByRole("alert")).toHaveTextContent(message);
  });

  /** Verifies that the page links to Privacy, and says so if the options can't load. */
  it("links to Privacy, and says so if the options can't load", async () => {
    mockFetch({ "GET /api/auth/methods": jsonResponse(500) });
    renderAt(<SignInPage />, "/signin");
    expect(await screen.findByText(/Couldn't load the sign-in options/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
  });
});

/** Groups checks for signInMethodsPage. */
describe("SignInMethodsPage", () => {
  const microsoft = { id: "m1", kind: "microsoft", label: "alice@example.com", createdAt: "2026-01-02T00:00:00.000Z", lastUsedAt: "2026-03-04T00:00:00.000Z" };
  const passkey = { id: "p1", kind: "passkey", label: "Phone", createdAt: "2026-02-01T00:00:00.000Z", lastUsedAt: "2026-02-01T00:00:00.000Z" };

  /**
   * The list row for a method's label.
   * @param label - the label text.
   * @returns the row.
   */
  function rowFor(label: string) {
    return screen.getByText(label, { exact: false }).closest("li")!;
  }

  /** Verifies that the page lists each method with its kind and dates, and offers to add each kind. */
  it("lists each method with its kind and dates, and offers to add each kind", async () => {
    mockFetch({ "GET /api/me/sign-in-methods": { methods: [microsoft, passkey] }, "GET /api/auth/methods": ALL_METHODS });
    renderAt(<SignInMethodsPage />, "/account/sign-in");
    expect(await screen.findByText("alice@example.com")).toBeInTheDocument();
    expect(rowFor("alice@example.com")).toHaveTextContent("Microsoft:");
    expect(rowFor("alice@example.com")).toHaveTextContent(/Added .*2026.* Last used/);
    expect(screen.getByRole("link", { name: "Add Google" })).toHaveAttribute("href", "/api/auth/google?returnTo=%2Faccount%2Fsign-in&intent=add");
    expect(screen.getByRole("button", { name: "Add passkey" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
  });

  /** Verifies that the page removes a method and reloads the list. */
  it("removes a method and reloads the list", async () => {
    let methods = [microsoft, passkey];
    const { calls } = mockFetch({
      /**
       * Answers the GET /api/me/sign-in-methods fixture route.
       * @returns the fixture response for this request.
       */
      "GET /api/me/sign-in-methods": () => ({ methods }),
      /**
       * Answers the DELETE /api/me/sign-in-methods/m1 fixture route.
       * @returns the fixture response for this request.
       */
      "DELETE /api/me/sign-in-methods/m1": () => {
        methods = [passkey];
        return jsonResponse(204);
      },
      "GET /api/auth/methods": ALL_METHODS,
    });
    renderAt(<SignInMethodsPage />, "/account/sign-in");
    await screen.findByText("alice@example.com");
    await userEvent.click(within(rowFor("alice@example.com")).getByRole("button", { name: "Remove" }));
    await waitFor(
      /**
       * Retries until the expected render or request is observable.
       * @returns the output passed back to the caller.
       */
      () => expect(screen.queryByText("alice@example.com")).not.toBeInTheDocument());
    expect(calls.some(
      /**
       * Checks that removing a sign-in method sent a write request.
       * @param call - a request captured by the fetch mock.
       * @returns true for the method removal request.
       */
      (call) => call.method === "DELETE")).toBe(true);
  });

  /** Verifies that the page won't offer to remove the last method, and says why. */
  it("won't offer to remove the last method, and says why", async () => {
    mockFetch({ "GET /api/me/sign-in-methods": { methods: [microsoft] }, "GET /api/auth/methods": ALL_METHODS });
    renderAt(<SignInMethodsPage />, "/account/sign-in");
    await screen.findByText("alice@example.com");
    expect(within(rowFor("alice@example.com")).getByRole("button", { name: "Remove" })).toBeDisabled();
    expect(screen.getByText(/This is your only way to sign in/)).toBeInTheDocument();
  });

  /** Verifies that the page protects the last usable method and labels a disabled provider. */
  it("protects the last usable method and labels a disabled provider", async () => {
    const disabled = { ...microsoft, id: "g1", kind: "github", label: "GitHub account" };
    mockFetch({
      "GET /api/me/sign-in-methods": { methods: [microsoft, disabled] },
      "GET /api/auth/methods": { providers: ["microsoft"], passkeys: true },
    });
    renderAt(<SignInMethodsPage />, "/account/sign-in");
    await screen.findByText(disabled.label);
    expect(within(rowFor(disabled.label)).getByText("Unavailable for sign-in")).toBeInTheDocument();
    expect(within(rowFor(microsoft.label)).getByRole("button", { name: "Remove" })).toBeDisabled();
    expect(within(rowFor(disabled.label)).getByRole("button", { name: "Remove" })).toBeEnabled();
  });

  /** Checks the recovery instructions when every method on the account is unavailable. */
  it("asks for a working method before allowing removal when none can sign in", async () => {
    mockFetch({
      "GET /api/me/sign-in-methods": { methods: [microsoft] },
      "GET /api/auth/methods": { providers: ["github"], passkeys: true },
    });
    renderAt(<SignInMethodsPage />, "/account/sign-in");
    expect(await screen.findByText("Add a working sign-in method before removing an existing one.")).toBeInTheDocument();
    expect(within(rowFor(microsoft.label)).getByRole("button", { name: "Remove" })).toBeDisabled();
  });

  /** Verifies that the page renames a passkey. */
  it("renames a passkey", async () => {
    let methods = [microsoft, passkey];
    const { calls } = mockFetch({
      /**
       * Answers the GET /api/me/sign-in-methods fixture route.
       * @returns the fixture response for this request.
       */
      "GET /api/me/sign-in-methods": () => ({ methods }),
      /**
       * Answers the PATCH /api/me/passkeys/p1 fixture route.
       * @returns the fixture response for this request.
       */
      "PATCH /api/me/passkeys/p1": () => {
        methods = [microsoft, { ...passkey, label: "Tablet" }];
        return { ...passkey, label: "Tablet" };
      },
      "GET /api/auth/methods": ALL_METHODS,
    });
    renderAt(<SignInMethodsPage />, "/account/sign-in");
    await screen.findByText("Phone");
    // Only the passkey has Rename.
    expect(within(rowFor("alice@example.com")).queryByRole("button", { name: "Rename" })).not.toBeInTheDocument();
    await userEvent.click(within(rowFor("Phone")).getByRole("button", { name: "Rename" }));
    const input = screen.getByLabelText("Passkey name", { selector: "input[id^=rename]" });
    await userEvent.clear(input);
    await userEvent.type(input, "Tablet");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Tablet")).toBeInTheDocument();
    expect(calls.find(
      /**
       * Finds the expected method or request.
       * @param call - the captured API request.
       * @returns whether this is the desired entry.
       */
      (call) => call.method === "PATCH")?.body).toEqual({ name: "Tablet" });
  });

  /** Verifies that the page adds a named passkey. */
  it("adds a named passkey", async () => {
    const { calls } = mockFetch({
      "GET /api/me/sign-in-methods": { methods: [microsoft] },
      "GET /api/auth/methods": ALL_METHODS,
      "POST /api/auth/passkey/register/options": { challenge: "c" },
      "POST /api/auth/passkey/register/verify": jsonResponse(204),
    });
    renderAt(<SignInMethodsPage />, "/account/sign-in");
    await userEvent.type(await screen.findByPlaceholderText("e.g. Bob's iPhone"), "My laptop");
    await userEvent.click(screen.getByRole("button", { name: "Add passkey" }));
    await waitFor(
      /**
       * Retries until the expected render or request is observable.
       * @returns the output passed back to the caller.
       */
      () => expect(calls.find(
      /**
       * Finds the entries matching this condition.
       * @param call - the captured API request.
       * @returns whether this is the desired entry.
       */
      (call) => call.url === "/api/auth/passkey/register/verify")?.body).toEqual({ response: { id: "new-cred" }, name: "My laptop" }));
  });

  /** Verifies that the page explains a provider add that came back taken. */
  it("explains a provider add that came back taken", async () => {
    mockFetch({ "GET /api/me/sign-in-methods": { methods: [microsoft] }, "GET /api/auth/methods": ALL_METHODS });
    renderAt(<SignInMethodsPage />, "/account/sign-in?error=taken");
    expect(await screen.findByRole("alert")).toHaveTextContent("That sign-in already belongs to another account.");
  });
});
