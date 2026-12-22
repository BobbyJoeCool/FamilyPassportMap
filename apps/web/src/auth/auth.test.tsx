/** Verifies auth behavior in isolation. */
import { describe, it, expect } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { jsonResponse, mockFetch } from "../test/api";
import { signInPath } from "./signInPath";
import { useCurrentUser } from "./useCurrentUser";

/** Groups checks for signInPath. */
describe("signInPath", () => {
  /** Verifies that the component points at /signin with the return path encoded. */
  it("points at /signin with the return path encoded", () => {
    expect(signInPath("/us/compare")).toBe("/signin?returnTo=%2Fus%2Fcompare");
  });

  /** Verifies that the component keeps a query string intact through the round trip. */
  it("keeps a query string intact through the round trip", () => {
    const path = signInPath("/world/map?view=Asia&x=1");
    expect(new URLSearchParams(path.split("?")[1]).get("returnTo")).toBe("/world/map?view=Asia&x=1");
  });
});

/** Groups checks for useCurrentUser. */
describe("useCurrentUser", () => {
  const me = {
    user: { id: "u1", email: "alice@example.com", displayName: "Alice", avatarUrl: null },
    primaryPersonId: "p1",
  };

  /** Verifies that the component starts loading, then becomes ready with the signed-in User. */
  it("starts loading, then becomes ready with the signed-in User", async () => {
    mockFetch({ "GET /api/me": me });
    const { result } = renderHook(/** Renders the visit editor with the fixture inputs. @returns the test render of the visit editor. */ () => useCurrentUser());
    expect(result.current).toEqual({ status: "loading" });
    await waitFor(
      /**
       * Retries until the expected render or request is observable.
       * @returns the output passed back to the caller.
       */
      () => expect(result.current).toEqual({ status: "ready", currentUser: me }));
  });

  /** Verifies that the component is signedOut when the server answers 401. */
  it("is signedOut when the server answers 401", async () => {
    mockFetch({ "GET /api/me": jsonResponse(401) });
    const { result } = renderHook(/** Renders the visit editor with the fixture inputs. @returns the test render of the visit editor. */ () => useCurrentUser());
    await waitFor(
      /**
       * Retries until the expected render or request is observable.
       * @returns the output passed back to the caller.
       */
      () => expect(result.current).toEqual({ status: "signedOut" }));
  });

  /** Verifies that the component is error, with the message, when the server can't be reached. */
  it("is error, with the message, when the server can't be reached", async () => {
    mockFetch({
      /**
       * Answers the GET /api/me fixture route.
       * @returns the fixture response for this request.
       * @throws if the test fixture or assertion fails.
       */
      "GET /api/me": () => {
        throw new TypeError("Failed to fetch");
      },
    });
    const { result } = renderHook(/** Renders the visit editor with the fixture inputs. @returns the test render of the visit editor. */ () => useCurrentUser());
    await waitFor(
      /**
       * Retries until the expected render or request is observable.
       * @returns the output passed back to the caller.
       */
      () => expect(result.current).toEqual({ status: "error", message: "Failed to fetch" }));
  });

  /** Verifies that the component asks the server only once. */
  it("asks the server only once", async () => {
    const { calls } = mockFetch({ "GET /api/me": me });
    const { result, rerender } = renderHook(
      /**
       * Renders the visit editor with the fixture inputs.
       * @returns the test render of the visit editor.
       */
      () => useCurrentUser());
    await waitFor(
      /**
       * Retries until the expected render or request is observable.
       * @returns the output passed back to the caller.
       */
      () => expect(result.current.status).toBe("ready"));
    rerender();
    expect(calls).toHaveLength(1);
  });
});
