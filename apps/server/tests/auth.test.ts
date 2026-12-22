/** Covers session routing, sign-in configuration, and public and private HTTP boundaries. */
import { afterEach, describe, it, expect, vi } from "vitest";
import request from "supertest";
import { app } from "../src/app.js";
import { startupProblems } from "../src/auth/config.js";
import { completeSignIn, fakeCode, identityFor, newAgent, sessionCookieFrom, signIn } from "./helpers.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Signs a User in and completes their welcome step, so later sign-ins go to `returnTo`
 * rather than to /welcome.
 * @param name - a short lowercase name ("alice").
 */
async function finishWelcome(name: string): Promise<void> {
  const agent = await signIn(name);
  await agent.post("/api/me/primary-person").send({ name, colorHex: "#123456" });
}

/** Groups checks for signing in. */
describe("Signing in", () => {
  /** Verifies that the current-User endpoint returns 401 when signed out. */
  it("GET /api/me is 401 when signed out", async () => {
    const res = await request(app).get("/api/me");
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Not signed in" });
  });

  /** Verifies that signing in with Microsoft creates a User that /api/me returns. */
  it("signing in with Microsoft creates a User that /api/me returns", async () => {
    const alice = await signIn("alice");
    const res = await alice.get("/api/me");
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({
      email: "alice@example.com",
      displayName: "Alice",
      // Microsoft's ID token has no picture.
      avatarUrl: null,
    });
    expect(res.body.user.id).toBeDefined();
  });
});

/** Groups checks for sign-in outcomes. */
describe("Sign-in outcomes", () => {
  /** Verifies that signing in again with the same Microsoft account reuses the User and refreshes their profile. */
  it("signing in again with the same Microsoft account reuses the User and refreshes their profile", async () => {
    const first = await (await signIn("alice")).get("/api/me");

    const agent = newAgent();
    const renamed = identityFor("alice", { name: "Alice Smith", email: "alice.smith@example.com" });
    await completeSignIn(agent, fakeCode(renamed));
    const second = await agent.get("/api/me");

    expect(second.body.user).toEqual({
      id: first.body.user.id,
      email: "alice.smith@example.com",
      displayName: "Alice Smith",
      avatarUrl: null,
    });
  });

  /** Verifies that a successful sign-in redirects to the requested page. */
  it("a successful sign-in redirects to the requested page", async () => {
    await finishWelcome("alice");
    const res = await completeSignIn(newAgent(), fakeCode(identityFor("alice")), "/world/list");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("/world/list");
  });

  /**
   * Verifies that an outside returnTo (the supplied value) falls back to the US map.
   * @param returnTo - the requested route to restore after sign-in.
   */
  it.each(["https://evil.example.com/", "//evil.example.com/", "/\\evil.example.com", "javascript:alert(1)"])(
    "an outside returnTo (%s) falls back to the US map",
    async (returnTo) => {
      await finishWelcome("alice");
      const res = await completeSignIn(newAgent(), fakeCode(identityFor("alice")), returnTo);
      expect(res.headers.location).toBe("/us/map");
    },
  );

  /** Verifies that a work or school account signs in like a personal one. */
  it("a work or school account signs in like a personal one", async () => {
    const agent = newAgent();
    const res = await completeSignIn(agent, fakeCode(identityFor("alice", { isPersonalAccount: false })));
    expect(res.headers.location).toBe("/welcome");
    expect((await agent.get("/api/me")).body.user).toMatchObject({ email: "alice@example.com" });
  });

  /** Verifies that two accounts with the same email are two different Users. */
  it("two accounts with the same email are two different Users", async () => {
    const personal = newAgent();
    await completeSignIn(personal, fakeCode(identityFor("alice")));
    const work = newAgent();
    await completeSignIn(work, fakeCode(identityFor("alice", { subject: "microsoft-alice-work", isPersonalAccount: false })));

    // Users are keyed by Microsoft's account id, never by email, which a work directory can set freely.
    expect((await personal.get("/api/me")).body.user.id).not.toBe((await work.get("/api/me")).body.user.id);
  });

  /** Verifies that cancelling at Microsoft returns to the sign-in page with a cancelled message. */
  it("cancelling at Microsoft returns to the sign-in page with a cancelled message", async () => {
    const agent = newAgent();
    await agent.get("/api/auth/microsoft");
    const res = await agent.get("/api/auth/microsoft/callback").query({ error: "access_denied" });
    expect(res.headers.location).toBe("/signin?error=cancelled");
  });

  /** Verifies that a code Microsoft rejects ends in a failed sign-in. */
  it("a code Microsoft rejects ends in a failed sign-in", async () => {
    const res = await completeSignIn(newAgent(), "bad-code");
    expect(res.headers.location).toBe("/signin?error=failed");
  });

  /** Verifies that a callback that this browser didn't start (state mismatch) fails. */
  it("a callback that this browser didn't start (state mismatch) fails", async () => {
    const agent = newAgent();
    await agent.get("/api/auth/microsoft");
    const res = await agent
      .get("/api/auth/microsoft/callback")
      .query({ code: fakeCode(identityFor("alice")), state: "forged" });
    expect(res.headers.location).toBe("/signin?error=failed");
    expect((await agent.get("/api/me")).status).toBe(401);
  });

  /** Verifies that a callback with no sign-in started at all fails. */
  it("a callback with no sign-in started at all fails", async () => {
    const res = await request(app)
      .get("/api/auth/microsoft/callback")
      .query({ code: fakeCode(identityFor("alice")), state: "anything" });
    expect(res.headers.location).toBe("/signin?error=failed");
  });
});

/** Groups checks for sessions. */
describe("Sessions", () => {
  /** Clears fixture state after each case. */
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Verifies that signing out ends the session. */
  it("signing out ends the session", async () => {
    const alice = await signIn("alice");
    expect((await alice.post("/api/auth/signout")).status).toBe(204);
    expect((await alice.get("/api/me")).status).toBe(401);
  });

  /** Verifies that the server refuses a session unused for more than 30 days, even if the cookie is still sent. */
  it("the server refuses a session unused for more than 30 days, even if the cookie is still sent", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-01-01T00:00:00Z") });
    const signedIn = await completeSignIn(newAgent(), fakeCode(identityFor("alice")));
    // Send the cookie by hand: a real browser drops it after Max-Age, but a copied cookie
    // must still be refused by the server itself.
    const sessionCookie = sessionCookieFrom(signedIn);

    vi.setSystemTime(new Date(Date.now() + 31 * DAY_MS)); // never used since sign-in
    expect((await request(app).get("/api/me").set("Cookie", sessionCookie)).status).toBe(401);
  });

  /** Verifies that using the app keeps the session alive past 30 days from sign-in. */
  it("using the app keeps the session alive past 30 days from sign-in", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-01-01T00:00:00Z") });
    const alice = await signIn("alice");

    vi.setSystemTime(new Date(Date.now() + 20 * DAY_MS));
    expect((await alice.get("/api/me")).status).toBe(200);

    vi.setSystemTime(new Date(Date.now() + 20 * DAY_MS)); // 40 days after sign-in
    expect((await alice.get("/api/me")).status).toBe(200);
  });
});

/** Groups checks for protected routes. */
describe("Protected routes", () => {
  /**
   * Verifies that the supplied value the supplied value is 401 when signed out.
   * @param method - the HTTP verb or sign-in method being handled.
   * @param path - the requested URL path.
   */
  it.each([
    ["get", "/api/people"],
    ["get", "/api/people/allowance"],
    ["post", "/api/me/primary-person"],
    ["delete", "/api/me"],
    ["post", "/api/people/some-id/claim"],
    ["post", "/api/people"],
    ["patch", "/api/people/some-id"],
    ["delete", "/api/people/some-id"],
    ["post", "/api/people/some-id/photo"],
    ["get", "/api/people/some-id/visits"],
    ["put", "/api/people/some-id/visits/CA"],
    ["delete", "/api/people/some-id/visits/CA"],
    ["get", "/api/people/some-id/countries"],
    ["put", "/api/people/some-id/countries/FR"],
    ["delete", "/api/people/some-id/countries/FR"],
    ["get", "/api/visits"],
    ["get", "/api/countries"],
  ] as const)("%s %s is 401 when signed out", async (method, path) => {
    const res = await request(app)[method](path);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Not signed in" });
  });

  /** Verifies that GET /api/health stays public. */
  it("GET /api/health stays public", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
  });
});

/** Groups checks for HTTP boundaries. */
describe("HTTP boundaries", () => {
  /** Verifies that the server answers an unknown signed-in API route with a JSON 404. */
  it("answers an unknown signed-in API route with a JSON 404", async () => {
    const agent = await signIn("alice");
    const result = await agent.get("/api/missing-route");
    expect(result.status).toBe(404);
    expect(result.headers["content-type"]).toMatch(/^application\/json/);
    expect(result.body).toEqual({ error: "API endpoint not found" });
  });

  /** Verifies that the server limits the avatar policy to same-origin assets and provider image hosts. */
  it("limits the avatar policy to same-origin assets and provider image hosts", async () => {
    const result = await newAgent().get("/api/health");
    expect(result.headers["content-security-policy"]).toContain(
      "img-src 'self' data: https://avatars.githubusercontent.com https://*.googleusercontent.com;",
    );
  });
});

/** Groups checks for sign-in configuration. */
describe("Sign-in configuration", () => {
  const microsoft = { MICROSOFT_CLIENT_ID: "id", MICROSOFT_CLIENT_SECRET: "secret" };

  /** Verifies that the server needs APP_BASE_URL and at least one provider. */
  it("needs APP_BASE_URL and at least one provider", () => {
    expect(startupProblems({})).toEqual([
      "missing app setting APP_BASE_URL",
      expect.stringContaining("no sign-in provider is configured"),
    ]);
  });

  /** Verifies that the server is satisfied by any one complete provider. */
  it("is satisfied by any one complete provider", () => {
    expect(startupProblems({ APP_BASE_URL: "http://x", ...microsoft })).toEqual([]);
    expect(startupProblems({ APP_BASE_URL: "http://x", GITHUB_CLIENT_ID: "id", GITHUB_CLIENT_SECRET: "s" })).toEqual([]);
  });

  /** Verifies that the server doesn't count a provider missing its secret. */
  it("doesn't count a provider missing its secret", () => {
    expect(startupProblems({ APP_BASE_URL: "http://x", MICROSOFT_CLIENT_ID: "id" })).toEqual([
      expect.stringContaining("no sign-in provider is configured"),
    ]);
  });

  /** Verifies that the server still refuses old mail settings on their own, since email codes are gone. */
  it("still refuses old mail settings on their own, since email codes are gone", () => {
    const oldMailSettings = { SMTP_HOST: "h", SMTP_PORT: "587", SMTP_USER: "u", SMTP_PASSWORD: "p", MAIL_FROM: "a@b.c" };
    expect(startupProblems({ APP_BASE_URL: "http://x", ...oldMailSettings })).toEqual([
      expect.stringContaining("no sign-in provider is configured"),
    ]);
  });
});
