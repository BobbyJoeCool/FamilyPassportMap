/** Central response handling for real and demo JSON API calls. */
import { signInPath } from "../auth/signInPath";
import { loadPage } from "../navigation";

/**
 * Shared response handler for every API call: parses a successful JSON body, or throws
 * an `Error` carrying the server's message for a failed one.
 * @param response - the raw `fetch` response.
 * @returns the parsed JSON body, typed as `T`.
 * @throws if the request fails or returns an invalid response.
 */
export async function handleResponse<T>(response: Response): Promise<T> {
  // The session expired (or was ended elsewhere) mid-use: go sign in, then come back here.
  if (response.status === 401) {
    redirectToSignIn();
    throw new Error("Not signed in");
  }
  // Request failed — try to pull a server-provided error message, falling back to the
  // HTTP status if the body isn't JSON (e.g. a network-layer error page).
  if (!response.ok) {
    const body = await response.json().catch(/** Falls back to the status message when the error body is invalid JSON. @returns null for an unreadable body. */ () => null);
    throw new Error(body?.error ?? `Request failed with status ${response.status}`);
  }
  // No response body to parse (e.g. a successful DELETE).
  if (response.status === 204) {
    return undefined as T;
  }
  // A stale client or gateway can return a successful HTML page in place of JSON.
  const mediaType = response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (mediaType !== "application/json" && !mediaType?.endsWith("+json")) {
    throw new Error("The server returned an unexpected response. Reload the page and try again.");
  }
  return response.json() as Promise<T>;
}

/**
 * Sends the browser to the sign-in page with the current page as the place to come back to.
 * A full page load (not a router navigation) so nothing from the old session stays in memory.
 */
export function redirectToSignIn(): void {
  loadPage(signInPath(window.location.pathname + window.location.search));
}
