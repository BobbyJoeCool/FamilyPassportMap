/** Covers account avatar behavior, menu actions, and account deletion confirmation. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { SignedInUser } from "@familypassportmap/shared";
import { jsonResponse, mockFetch } from "../test/api";

vi.mock("../navigation",
  /**
   * Supplies a local test replacement for the imported module.
   * @returns the mock module exports used by this suite.
   */
  () => ({ loadPage: vi.fn() }));
const { loadPage } = await import("../navigation");
const { UserMenu } = await import("./UserMenu");
const { DeleteAccountDialog } = await import("./DeleteAccountDialog");

const user = { id: "u1", email: "alice@example.com", displayName: "Alice Smith", avatarUrl: null };

/** Prepares independent fixture state before each case. */
beforeEach(() => {
  vi.mocked(loadPage).mockClear();
});

/** Renders the user menu inside a router (it links to /privacy). */
function renderMenu() {
  render(
    <MemoryRouter>
      <UserMenu user={user} />
    </MemoryRouter>,
  );
}

/** Groups checks for userMenu. */
describe("UserMenu", () => {
  /** Verifies that the component falls back to an initial and retries when the provider image URL changes. */
  it("falls back to an initial and retries when the provider image URL changes", () => {
    const first = "https://avatars.githubusercontent.com/u/1";
    const second = "https://lh3.googleusercontent.com/avatar";
    const { container, rerender } = render(<MemoryRouter><UserMenu user={{ ...user, avatarUrl: first }} /></MemoryRouter>);
    const image = container.querySelector("img")!;
    expect(image).toHaveAttribute("referrerpolicy", "no-referrer");
    fireEvent.error(image);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("button", { name: `${user.displayName} account menu` }).querySelector("[aria-hidden]")).toHaveTextContent("A");

    rerender(<MemoryRouter><UserMenu user={{ ...user, avatarUrl: second }} /></MemoryRouter>);
    expect(container.querySelector("img")).toHaveAttribute("src", second);
  });

  /** Checks that the closed menu button identifies the user and what the button opens. */
  it("names the closed account menu button after the user", () => {
    renderMenu();
    const toggle = screen.getByRole("button", { name: "Alice Smith account menu" });
    expect(toggle).toHaveTextContent("A");
    expect(toggle).toHaveAttribute("aria-haspopup", "menu");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  /** Verifies that the component opens to show the name, email, Privacy, Sign out and Delete account. */
  it("opens to show the name, email, Privacy, Sign out and Delete account", async () => {
    renderMenu();
    await userEvent.click(screen.getByRole("button", { name: /Alice Smith/ }));
    const menu = screen.getByRole("menu");
    expect(menu).toHaveTextContent("alice@example.com");
    expect(screen.getByRole("menuitem", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
    expect(screen.getByRole("menuitem", { name: "Sign out" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Delete account" })).toBeInTheDocument();
  });

  /** Verifies that the component signs out, then reloads onto the sign-in page. */
  it("signs out, then reloads onto the sign-in page", async () => {
    const { calls } = mockFetch({ "POST /api/auth/signout": jsonResponse(204) });
    renderMenu();
    await userEvent.click(screen.getByRole("button", { name: /Alice Smith/ }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
    await waitFor(
      /**
       * Retries until the expected render or request is observable.
       * @returns the output passed back to the caller.
       */
      () => expect(loadPage).toHaveBeenCalledWith("/signin"));
    expect(calls).toHaveLength(1);
  });

  /** Verifies that the component stays put and says so when sign-out fails. */
  it("stays put and says so when sign-out fails", async () => {
    mockFetch({ "POST /api/auth/signout": jsonResponse(500) });
    renderMenu();
    await userEvent.click(screen.getByRole("button", { name: /Alice Smith/ }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't sign out");
    expect(loadPage).not.toHaveBeenCalled();
  });

  /** Verifies that the component opens the delete confirmation from Delete account, closing the menu. */
  it("opens the delete confirmation from Delete account, closing the menu", async () => {
    renderMenu();
    await userEvent.click(screen.getByRole("button", { name: /Alice Smith/ }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Delete account" }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Delete your account?" })).toBeInTheDocument();
  });
});

/** Groups checks for deleteAccountDialog. */
describe("DeleteAccountDialog", () => {
  /** Verifies that the component opens as a modal listing everything that will be deleted. */
  it("opens as a modal listing everything that will be deleted", () => {
    render(<DeleteAccountDialog onClose={/** Clears the confirmation state when the dialog closes. */ () => {}} />);
    const dialog = screen.getByRole("dialog", { name: "Delete your account?" });
    expect(dialog).toHaveAttribute("open");
    expect(dialog).toHaveTextContent("all your People");
    expect(dialog).toHaveTextContent("This can't be undone.");
  });

  /** Exercises this case — Cancel closes without calling the API. */
  it("Cancel closes without calling the API", async () => {
    const { calls } = mockFetch({});
    const onClose = vi.fn();
    render(<DeleteAccountDialog onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
    expect(calls).toHaveLength(0);
  });

  /** Exercises this case — Escape closes without calling the API. */
  it("Escape closes without calling the API", async () => {
    const { calls } = mockFetch({});
    const onClose = vi.fn();
    render(<DeleteAccountDialog onClose={onClose} />);
    screen.getByRole("dialog").dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(onClose).toHaveBeenCalled();
    expect(calls).toHaveLength(0);
  });

  /** Verifies that the component deletes the account, then reloads onto the sign-in page. */
  it("deletes the account, then reloads onto the sign-in page", async () => {
    const { calls } = mockFetch({ "DELETE /api/me": jsonResponse(204) });
    render(<DeleteAccountDialog onClose={/** Clears the confirmation state when the dialog closes. */ () => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    await waitFor(
      /**
       * Retries until the expected render or request is observable.
       * @returns the output passed back to the caller.
       */
      () => expect(loadPage).toHaveBeenCalledWith("/signin"));
    expect(calls[0]).toMatchObject({ method: "DELETE", url: "/api/me" });
  });

  /** Verifies that the component disables both buttons while deleting, and Escape can't cancel then. */
  it("disables both buttons while deleting, and Escape can't cancel then", async () => {
    /** Provides a callable placeholder until the test captures the pending response resolver. */
    let finish: (res: Response) => void = () => {};
    mockFetch({
      /**
       * Answers the DELETE /api/me fixture route.
       * @returns the fixture response for this request.
       */
      "DELETE /api/me": () => new Promise<Response>(
      /**
       * Captures or completes the asynchronous operation’s result.
       * @param resolve - completes the pending promise.
       * @returns the output passed back to the caller.
       */
      (resolve) => (finish = resolve)) });
    const onClose = vi.fn();
    render(<DeleteAccountDialog onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    expect(screen.getByRole("button", { name: "Deleting…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    screen.getByRole("dialog").dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(onClose).not.toHaveBeenCalled();
    finish(jsonResponse(204));
    await waitFor(
      /**
       * Retries until the expected render or request is observable.
       * @returns the output passed back to the caller.
       */
      () => expect(loadPage).toHaveBeenCalledWith("/signin"));
  });

  /** Verifies that the component stays open with an error when the delete fails. */
  it("stays open with an error when the delete fails", async () => {
    mockFetch({ "DELETE /api/me": jsonResponse(500) });
    render(<DeleteAccountDialog onClose={/** Clears the confirmation state when the dialog closes. */ () => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't delete your account");
    expect(screen.getByRole("button", { name: "Delete my account" })).toBeEnabled();
    expect(loadPage).not.toHaveBeenCalled();
  });
});

/** Groups checks for userMenu (Phase 13). */
describe("UserMenu (Phase 13)", () => {
  /**
   * Renders the menu for a given User and opens it.
   * @param overrides - fields to change on the default test User.
   */
  async function openMenuFor(overrides: Partial<SignedInUser>) {
    render(
      <MemoryRouter>
        <UserMenu user={{ ...user, ...overrides }} />
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole("button"));
  }

  /** Verifies that the component links to Sign-in methods. */
  it("links to Sign-in methods", async () => {
    await openMenuFor({});
    expect(screen.getByRole("menuitem", { name: "Sign-in methods" })).toHaveAttribute("href", "/account/sign-in");
  });

  /** Verifies that the component shows the email as the name for an account with no name yet, without repeating it. */
  it("shows the email as the name for an account with no name yet, without repeating it", async () => {
    await openMenuFor({ displayName: "", email: "ann@mail.test" });
    expect(screen.getByRole("button", { name: /ann@mail.test/ })).toHaveTextContent("A");
    expect(screen.getByRole("menu").textContent?.match(/ann@mail\.test/g)).toHaveLength(1);
  });

  /** Verifies that the component shows 'New user' for a passkey account with no name or email. */
  it("shows 'New user' for a passkey account with no name or email", async () => {
    await openMenuFor({ displayName: "", email: null });
    expect(screen.getByRole("menu")).toHaveTextContent("New user");
  });

  /** Verifies that the component shows the provider's picture when there is one. */
  it("shows the provider's picture when there is one", () => {
    render(
      <MemoryRouter>
        <UserMenu user={{ ...user, avatarUrl: "https://avatars.test/a.png" }} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("button").querySelector("img")).toHaveAttribute("src", "https://avatars.test/a.png");
  });
});
