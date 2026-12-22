/** Covers the browser client’s JSON response contract and session redirects. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { jsonResponse } from "../test/api";

vi.mock("../navigation",
  /**
   * Supplies a local test replacement for the imported module.
   * @returns the mock module exports used by this suite.
   */
  () => ({ loadPage: vi.fn() }));
const { loadPage } = await import("../navigation");
const { handleResponse, redirectToSignIn } = await import("./http");

/** Prepares independent fixture state before each case. */
beforeEach(() => {
  vi.mocked(loadPage).mockClear();
  window.history.replaceState(null, "", "/world/list?view=Europe");
});

/** Groups checks for handleResponse. */
describe("handleResponse", () => {
  /** Verifies that the API client returns the parsed JSON body of a success. */
  it("returns the parsed JSON body of a success", async () => {
    await expect(handleResponse(jsonResponse(200, { id: "p1" }))).resolves.toEqual({ id: "p1" });
  });

  /** Verifies that the API client returns undefined for 204 No Content. */
  it("returns undefined for 204 No Content", async () => {
    await expect(handleResponse(jsonResponse(204))).resolves.toBeUndefined();
  });

  /** Verifies that the API client reports a successful HTML response as an API contract error. */
  it("reports a successful HTML response as an API contract error", async () => {
    const html = new Response("<html>App shell</html>", { headers: { "Content-Type": "text/html" } });
    await expect(handleResponse(html)).rejects.toThrow("unexpected response");
  });

  /** Verifies that the API client throws the server's error message for a failure. */
  it("throws the server's error message for a failure", async () => {
    await expect(handleResponse(jsonResponse(400, { error: "Name is required" }))).rejects.toThrow("Name is required");
  });

  /** Verifies that the API client falls back to the status when the error body isn't JSON. */
  it("falls back to the status when the error body isn't JSON", async () => {
    await expect(handleResponse(new Response("<html>Bad gateway</html>", { status: 502 }))).rejects.toThrow(
      "Request failed with status 502",
    );
  });

  /** Verifies that the API client falls back to the status when the JSON has no error field. */
  it("falls back to the status when the JSON has no error field", async () => {
    await expect(handleResponse(jsonResponse(500, { message: "oops" }))).rejects.toThrow("Request failed with status 500");
  });

  /** Verifies that the API client sends a 401 to sign-in, coming back to the current page. */
  it("sends a 401 to sign-in, coming back to the current page", async () => {
    await expect(handleResponse(jsonResponse(401, { error: "Not signed in" }))).rejects.toThrow("Not signed in");
    expect(loadPage).toHaveBeenCalledWith("/signin?returnTo=%2Fworld%2Flist%3Fview%3DEurope");
  });

  /** Verifies that the API client does not redirect for other failures. */
  it("does not redirect for other failures", async () => {
    await handleResponse(jsonResponse(404, { error: "Person not found" })).catch(/** Suppresses the already handled rejection. */ () => {});
    expect(loadPage).not.toHaveBeenCalled();
  });
});

/** Groups checks for redirectToSignIn. */
describe("redirectToSignIn", () => {
  /** Verifies that the API client keeps the current path and query as the return target. */
  it("keeps the current path and query as the return target", () => {
    window.history.replaceState(null, "", "/people");
    redirectToSignIn();
    expect(loadPage).toHaveBeenCalledWith("/signin?returnTo=%2Fpeople");
  });
});
