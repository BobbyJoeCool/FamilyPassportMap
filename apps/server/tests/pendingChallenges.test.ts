/** Verifies challenge lifetime, capacity, and single-use behavior without HTTP traffic. */
import { expect, it } from "vitest";
import { createPendingChallenges, type PasskeyChallenge } from "../src/auth/pendingChallenges.js";

const challenge: PasskeyChallenge = { challenge: "example", purpose: "sign-in", userId: null };

/**
 * Keeps the test clock stationary so expiry cannot affect capacity tests.
 * @returns the fixed time in milliseconds.
 */
function fixedClock(): number {
  return 0;
}

/** Checks that issuing a challenge at capacity evicts only the oldest pending request. */
it("issues new challenges at capacity and keeps the newest ones usable", () => {
  const store = createPendingChallenges(2, 10, fixedClock);
  const first = store.issue(challenge, undefined);
  const second = store.issue(challenge, undefined);
  const third = store.issue(challenge, undefined);

  expect(store.take(first, "sign-in")).toBeNull();
  expect(store.take(second, "sign-in")).toBe(challenge);
  expect(store.take(third, "sign-in")).toBe(challenge);
  expect(store.take(third, "sign-in")).toBeNull();
});

/** Checks that expired entries free their slots before the store considers evicting a live request. */
it("clears expired challenges before making room for new ones", () => {
  let time = 0;
  const store = createPendingChallenges(2, 10,
    /**
     * Supplies the monotonic clock used to expire pending passkey requests.
     * @returns monotonic time in milliseconds.
     */
    () => time);
  const first = store.issue(challenge, undefined);
  time = 5;
  const second = store.issue(challenge, undefined);

  time = 10;
  const third = store.issue(challenge, undefined);
  expect(store.take(first, "sign-in")).toBeNull();
  expect(store.take(second, "sign-in")).toBe(challenge);
  expect(store.take(third, "sign-in")).toBe(challenge);
});

/** Verifies that the server allows a browser to replace its own pending challenge at capacity. */
it("allows a browser to replace its own pending challenge at capacity", () => {
  const store = createPendingChallenges(2, 10, fixedClock);
  const otherBrowser = store.issue(challenge, undefined);
  const first = store.issue(challenge, undefined);
  const second = store.issue(challenge, first);
  expect(store.take(otherBrowser, "sign-in")).toBe(challenge);
  expect(store.take(first, "sign-in")).toBeNull();
  expect(store.take(second, "register")).toBeNull();
  expect(store.take(second, "sign-in")).toBeNull();
});

/** Checks that callers cannot construct a store with no usable slots. */
it("rejects a capacity below one", () => {
  expect(
    /**
     * Attempts to build a store without any slots.
     * @returns the challenge store if construction succeeds.
     * @throws when the store rejects the capacity.
     */
    () => createPendingChallenges(0, 10),
  ).toThrow(RangeError);
});
