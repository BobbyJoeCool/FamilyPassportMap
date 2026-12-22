/** Provides Supertest agents and fake provider identities for account and API tests. */
import http from "node:http";
import { afterAll } from "vitest";
import request from "supertest";
import { app } from "../src/app.js";
import type { MicrosoftIdentity } from "../src/auth/microsoft.js";

/** A Supertest agent: keeps cookies between requests, like a browser. */
export type TestAgent = ReturnType<typeof request.agent>;

// One server, listening for the whole test file, shared by every agent. Given a bare app, a
// Supertest agent re-listens and closes the same server around every request, which races
// under parallel test files (stale or mismatched responses). Supertest never closes a server
// that was already listening, so this one stays up. (Keep-alive is also off; see setup.ts.)
const server = http.createServer(app).listen(0);
/** Clears fixture state after the suite. */
afterAll(() => {
  server.close();
});

/**
 * A fresh "browser" with an empty cookie jar.
 * @returns a new agent.
 */
export function newAgent(): TestAgent {
  return request.agent(server);
}

/**
 * Encodes a fake Microsoft identity as an authorization "code". The faked Microsoft adapter (see
 * tests/setup.ts) decodes it back, so a test chooses exactly who Microsoft says signed in.
 * @param identity - the identity Microsoft should report.
 * @returns the code to pass to the callback.
 */
export function fakeCode(identity: MicrosoftIdentity): string {
  return Buffer.from(JSON.stringify(identity)).toString("base64url");
}

/**
 * Builds a complete fake Microsoft identity for a test user, signed in with a personal account.
 * @param name - a short lowercase name ("alice"); also used for the subject and email.
 * @param overrides - any fields to change (e.g. `isPersonalAccount: false` for a work account).
 * @returns the identity.
 */
export function identityFor(name: string, overrides: Partial<MicrosoftIdentity> = {}): MicrosoftIdentity {
  return {
    subject: `microsoft-${name}`,
    email: `${name}@example.com`,
    name: name.charAt(0).toUpperCase() + name.slice(1),
    isPersonalAccount: true,
    ...overrides,
  };
}

/**
 * Walks the real sign-in flow (start → Microsoft → callback) with the faked adapter.
 * @param agent - the cookie-keeping agent to sign in.
 * @param code - what Microsoft hands back to the callback (see `fakeCode`).
 * @param returnTo - optional page to come back to.
 * @returns the callback's response (a redirect).
 * @throws if the test fixture or assertion fails.
 */
export async function completeSignIn(agent: TestAgent, code: string, returnTo?: string) {
  const start = await agent.get("/api/auth/microsoft").query(returnTo === undefined ? {} : { returnTo });
  // Starting sign-in always redirects to Microsoft; anything else is a broken test setup.
  if (start.status !== 302) {
    throw new Error(`Sign-in start returned ${start.status}: ${JSON.stringify(start.body)} ${start.text}`);
  }
  const state = new URL(start.headers.location).searchParams.get("state");
  return agent.get("/api/auth/microsoft/callback").query({ code, state });
}

/**
 * The session cookie a response set, as a `Cookie` header value — for sending a copy of it by
 * hand after the agent's own jar has dropped it.
 * @param res - a response that set the session cookie (e.g. the sign-in callback).
 * @returns the `fpm_session=<token>` pair.
 */
export function sessionCookieFrom(res: { headers: Record<string, unknown> }): string {
  const cookies = res.headers["set-cookie"] as string[];
  return cookies.find(
    /**
     * Finds the entries matching this condition.
     * @param cookie - the test session cookie.
     * @returns whether this is the desired entry.
     */
    (cookie) => cookie.startsWith("fpm_session="))!.split(";")[0];
}

/**
 * Signs a fresh agent in as the named test User.
 * @param name - a short lowercase name ("alice").
 * @returns an agent carrying that User's session cookie.
 * @throws if the test fixture or assertion fails.
 */
export async function signIn(name: string): Promise<TestAgent> {
  const agent = newAgent();
  const res = await completeSignIn(agent, fakeCode(identityFor(name)));
  // A failed sign-in redirects to /signin — fail loudly rather than test as signed-out.
  if (res.status !== 302 || res.headers.location.startsWith("/signin")) {
    throw new Error(`Test sign-in failed: ${res.status} ${res.headers.location}`);
  }
  return agent;
}

/** A fake Google or GitHub identity, as their faked adapters return it (see tests/setup.ts). */
export interface FakeProviderIdentity {
  subject: string;
  email: string | null;
  name: string | null;
  avatarUrl: string | null;
}

/**
 * Encodes a fake Google or GitHub identity as an authorization "code" for their faked adapters.
 * @param identity - what the provider should report.
 * @returns the code to pass to the callback.
 */
export function providerCode(identity: FakeProviderIdentity): string {
  return Buffer.from(JSON.stringify(identity)).toString("base64url");
}

/**
 * Walks a provider round trip (start → provider → callback) with a faked adapter.
 * @param agent - the cookie-keeping agent.
 * @param provider - "microsoft", "google" or "github".
 * @param code - what the provider hands back (see `fakeCode` / `providerCode`).
 * @param intent - "sign-in" (default) or "add".
 * @returns the callback's response (a redirect).
 * @throws if the test fixture or assertion fails.
 */
export async function completeProviderRoundTrip(
  agent: TestAgent,
  provider: string,
  code: string,
  intent: "sign-in" | "add" = "sign-in",
) {
  const start = await agent.get(`/api/auth/${provider}`).query({ intent });
  // Starting always redirects to the provider; anything else is a broken test setup.
  if (start.status !== 302) throw new Error(`${provider} start returned ${start.status}`);
  const state = new URL(start.headers.location).searchParams.get("state");
  return agent.get(`/api/auth/${provider}/callback`).query({ code, state });
}
