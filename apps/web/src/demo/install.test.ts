/** Covers the demo fetch adapter and browser object URL lifecycle. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { photoUrl, setPhotoUrlResolver } from "../api/photos";
import { createFakeApi, type FakeApi } from "./fakeApi";
import { createDemoFetch, demoPhotoUrls, isFakeApiRequest } from "./install";
import { DEMO_SEED } from "./seed";
import { createStore } from "./store";

/** Clears fixture state after each case. */
afterEach(() => {
  setPhotoUrlResolver(null);
});

/** Groups checks for createDemoFetch. */
describe("createDemoFetch", () => {
  /**
   * A demo fetch over stand-ins for the fake API and the real fetch.
   * @returns the demo fetch and both stand-ins.
   */
  function setup() {
    const handle = vi.fn(/** Returns the deterministic value used by the test. @returns the configured fixture value. */ async () => new Response("fake"));
    const realFetch = vi.fn(/** Returns the deterministic value used by the test. @returns the configured fixture value. */ async () => new Response("real"));
    const demoFetch = createDemoFetch({ handle } as FakeApi, realFetch as unknown as typeof fetch);
    return { handle, realFetch, demoFetch };
  }

  /** Verifies that the guest demo sends /api and /uploads requests to the fake API, with method and body. */
  it("sends /api and /uploads requests to the fake API, with method and body", async () => {
    const { handle, realFetch, demoFetch } = setup();
    await demoFetch("/api/people", { method: "POST", body: "{}" });
    await demoFetch("/uploads/demo-photo-1.png");
    expect(realFetch).not.toHaveBeenCalled();
    expect(handle).toHaveBeenNthCalledWith(1, "POST", new URL("/api/people", window.location.href), { method: "POST", body: "{}" });
    expect(handle).toHaveBeenNthCalledWith(2, "GET", new URL("/uploads/demo-photo-1.png", window.location.href), undefined);
  });

  /** Verifies that the guest demo sends everything else to the real fetch. */
  it("sends everything else to the real fetch", async () => {
    const { handle, realFetch, demoFetch } = setup();
    await demoFetch("/assets/index.js");
    await demoFetch("https://example.com/api/people");
    await demoFetch("/apiary");
    expect(handle).not.toHaveBeenCalled();
    expect(realFetch).toHaveBeenCalledTimes(3);
  });

  /** Verifies that the guest demo recognizes only same-origin /api/ and /uploads/ paths. */
  it("recognizes only same-origin /api/ and /uploads/ paths", () => {
    const here = window.location.origin;
    expect(isFakeApiRequest(new URL(`${here}/api/me`))).toBe(true);
    expect(isFakeApiRequest(new URL(`${here}/uploads/a.png`))).toBe(true);
    expect(isFakeApiRequest(new URL(`${here}/FamilyPassportMap/us/map`))).toBe(false);
    expect(isFakeApiRequest(new URL("https://elsewhere.test/api/me"))).toBe(false);
  });
});

/** Groups checks for demo photo URLs. */
describe("demo photo URLs", () => {
  /** Verifies that the guest demo revokes a displayed photo when it is replaced or its Person is removed. */
  it("revokes a displayed photo when it is replaced or its Person is removed", async () => {
    const store = createStore(DEMO_SEED);
    const person = store.people.find(
      /**
       * Finds the entries matching this condition.
       * @param props - the supplied inputs (profilePicturePath).
       * @returns whether this is the desired entry.
       */
      ({ profilePicturePath }) => profilePicturePath === "uploads/demo-seed-marge.svg")!;
    const api = createFakeApi(store, { delayMs: 0,
      /**
       * Returns the photo fixture directly so the test can focus on API and storage behavior.
       * @param photo - the photo Blob being processed.
       * @returns the supplied photo.
       */
      shrinkPhoto: async (photo) => photo });
    const resolvePhoto = demoPhotoUrls(store);
    const createObjectURL = vi.fn().mockReturnValueOnce("blob:demo/old").mockReturnValueOnce("blob:demo/new");
    const revokeObjectURL = vi.fn();
    const browserURL = URL;
    vi.stubGlobal("URL", class extends browserURL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    });

    expect(resolvePhoto(person.profilePicturePath!)).toBe("blob:demo/old");
    const form = new FormData();
    form.set("photo", new File(["image"], "marge.png", { type: "image/png" }));
    const changed = await api.handle("POST", new URL(`/api/people/${person.id}/photo`, window.location.href), { body: form });
    expect(changed.status).toBe(200);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:demo/old");
    expect(resolvePhoto(person.profilePicturePath!)).toBe("blob:demo/new");

    expect((await api.handle("DELETE", new URL(`/api/people/${person.id}`, window.location.href))).status).toBe(204);
    expect(revokeObjectURL).toHaveBeenLastCalledWith("blob:demo/new");
  });

  /** Verifies that the guest demo gives an in-memory photo one blob: URL, and anything else the server path. */
  it("gives an in-memory photo one blob: URL, and anything else the server path", () => {
    const store = createStore(DEMO_SEED);
    const createObjectURL = vi.fn(/** Returns the deterministic value used by the test. @returns the configured fixture value. */ () => "blob:demo/1");
    // jsdom has no URL.createObjectURL; put a stand-in on for this test only.
    const original = URL.createObjectURL;
    URL.createObjectURL = createObjectURL;
    try {
      setPhotoUrlResolver(demoPhotoUrls(store));
      expect(photoUrl("uploads/demo-seed-marge.svg")).toBe("blob:demo/1");
      expect(photoUrl("uploads/demo-seed-marge.svg")).toBe("blob:demo/1");
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(photoUrl("uploads/gone.png")).toBe("/uploads/gone.png");
    } finally {
      URL.createObjectURL = original;
    }
  });

  /** Verifies that the guest demo uses the server's /uploads URL in the normal app. */
  it("uses the server's /uploads URL in the normal app", () => {
    expect(photoUrl("uploads/abc.jpg")).toBe("/uploads/abc.jpg");
  });
});
