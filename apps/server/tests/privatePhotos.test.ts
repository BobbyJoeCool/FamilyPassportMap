/** Exercises photo authorization and storage cleanup through the People API. */
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { describe, it, expect, beforeEach, vi } from "vitest";
import sharp from "sharp";
import { prisma } from "../src/db.js";
import { UPLOADS_DIR } from "../src/env.js";
import { photoFileOnDisk, reconcileOrphanedPhotos } from "../src/photos.js";
import { newAgent, signIn, type TestAgent } from "./helpers.js";

let alice: TestAgent;
let personId: string;
let photoUrl: string;

/**
 * Builds a small solid-color PNG.
 * @param background - the fill color.
 * @returns the encoded image bytes.
 */
function pngImage(background: string): Promise<Buffer> {
  return sharp({ create: { width: 50, height: 50, channels: 3, background } })
    .png()
    .toBuffer();
}

// Alice owns a Person with a photo; each test asks for that photo as someone else (or as her).
/** Signs in the fixture account before each case. */
beforeEach(async () => {
  alice = await signIn("alice");
  const person = await alice.post("/api/people").send({ name: "Kid", colorHex: "#ff0000" });
  personId = person.body.id;
  const upload = await alice.post(`/api/people/${personId}/photo`).attach("photo", await pngImage("#3366cc"), "kid.png");
  photoUrl = `/${upload.body.profilePicturePath}`;
});

/** Groups checks for private photos. */
describe("Private photos", () => {
  /** Verifies that the server serves a photo to the Owner of its Person. */
  it("serves a photo to the Owner of its Person", async () => {
    const res = await alice.get(photoUrl);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("image/png");
  });

  /** Verifies that the server returns 404 to a signed-out request. */
  it("returns 404 to a signed-out request", async () => {
    const res = await newAgent().get(photoUrl);
    expect(res.status).toBe(404);
  });

  /** Verifies that the server returns 404 to another User. */
  it("returns 404 to another User", async () => {
    const bob = await signIn("bob");
    const res = await bob.get(photoUrl);
    expect(res.status).toBe(404);
  });

  /** Verifies that the server returns 404 for a file name no Person has. */
  it("returns 404 for a file name no Person has", async () => {
    const res = await alice.get("/uploads/00000000-0000-0000-0000-000000000000.png");
    expect(res.status).toBe(404);
  });

  /** Verifies that the server removes a replaced photo and removes the current file on account deletion. */
  it("removes a replaced photo and removes the current file on account deletion", async () => {
    const replacement = await alice.post(`/api/people/${personId}/photo`).attach("photo", await pngImage("#00aa00"), "new.png");
    expect(replacement.status).toBe(200);
    expect((await alice.get(photoUrl)).status).toBe(404);
    await expect(fs.stat(photoFileOnDisk(photoUrl))).rejects.toMatchObject({ code: "ENOENT" });
    const current = replacement.body.profilePicturePath as string;
    expect((await alice.get(`/${current}`)).status).toBe(200);
    expect((await alice.delete("/api/me")).status).toBe(204);
    await expect(fs.stat(photoFileOnDisk(current))).rejects.toMatchObject({ code: "ENOENT" });
  });

  /** Verifies that the server removes a non-primary Person's file on deletion. */
  it("removes a non-primary Person's file on deletion", async () => {
    expect((await alice.delete(`/api/people/${personId}`)).status).toBe(204);
    await expect(fs.stat(photoFileOnDisk(photoUrl))).rejects.toMatchObject({ code: "ENOENT" });
  });

  /** Verifies that the server discards a staged upload when the replacement transaction fails. */
  it("discards a staged upload when the replacement transaction fails", async () => {
    const previousFiles = (await fs.readdir(UPLOADS_DIR)).sort();
    const failedWrite = vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("Photo commit failed"));
    try {
      const replacement = await alice.post(`/api/people/${personId}/photo`).attach("photo", await pngImage("#00aa00"), "new.png");
      expect(replacement.status).toBe(500);
      expect((await fs.readdir(UPLOADS_DIR)).sort()).toEqual(previousFiles);
      expect((await alice.get(photoUrl)).status).toBe(200);
    } finally {
      failedWrite.mockRestore();
    }
  });

  /** Verifies that the server reconciles historical uploads without removing legacy references or unrelated files. */
  it("reconciles historical uploads without removing legacy references or unrelated files", async () => {
    await prisma.person.update({ where: { id: personId }, data: { ownerId: null } });
    const orphan = photoFileOnDisk(`${randomUUID()}.png`);
    const unrelated = photoFileOnDisk("readme.txt");
    await fs.writeFile(orphan, await pngImage("#222222"));
    await fs.writeFile(unrelated, "Keep this file");

    expect(await reconcileOrphanedPhotos()).toBeGreaterThan(0);
    await expect(fs.stat(orphan)).rejects.toMatchObject({ code: "ENOENT" });
    await expect(fs.stat(photoFileOnDisk(photoUrl))).resolves.toBeDefined();
    await expect(fs.readFile(unrelated, "utf8")).resolves.toBe("Keep this file");
  });

  /** Checks that an empty or unrelated database cannot trigger deletion of every managed upload. */
  it("preserves managed uploads when no database photo references match", async () => {
    const file = photoFileOnDisk(photoUrl);
    const bytes = await fs.readFile(file);
    const warn = vi.spyOn(console, "warn").mockImplementation(/** Suppresses the expected startup warning in this test. */ () => {});
    try {
      // A populated database with different photo paths can also be the wrong database.
      await prisma.person.update({ where: { id: personId }, data: { profilePicturePath: `uploads/${randomUUID()}.png` } });
      expect(await reconcileOrphanedPhotos()).toBe(0);
      await expect(fs.readFile(file)).resolves.toEqual(bytes);

      await prisma.person.deleteMany();
      expect(await reconcileOrphanedPhotos()).toBe(0);
      await expect(fs.readFile(file)).resolves.toEqual(bytes);
      expect(warn).toHaveBeenCalledTimes(2);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining("Check DATABASE_URL and DATA_DIR"));
    } finally {
      warn.mockRestore();
    }
  });

  /** Verifies that the server returns 404 for a Legacy Person's photo, which nobody can view until it's Adopted. */
  it("returns 404 for a Legacy Person's photo, which nobody can view until it's Adopted", async () => {
    await prisma.person.update({ where: { id: personId }, data: { ownerId: null } });

    const res = await alice.get(photoUrl);
    expect(res.status).toBe(404);
  });

  /** Verifies that the server returns 404 when the Person's photo file is missing from disk. */
  it("returns 404 when the Person's photo file is missing from disk", async () => {
    await fs.rm(path.join(UPLOADS_DIR, path.basename(photoUrl)));
    const res = await alice.get(photoUrl);
    expect(res.status).toBe(404);
    // Only a photo that's actually sent carries the photo caching header.
    expect(res.headers["cache-control"]).toBeUndefined();
  });

  /** Verifies that the server returns 404 for any other path under /uploads. */
  it("returns 404 for any other path under /uploads", async () => {
    expect((await alice.get("/uploads/")).status).toBe(404);
    expect((await alice.get(`/uploads/nested${photoUrl}`)).status).toBe(404);
  });

  /** Verifies that the server tells caches not to share or keep the photo without asking again. */
  it("tells caches not to share or keep the photo without asking again", async () => {
    const res = await alice.get(photoUrl);
    expect(res.headers["cache-control"]).toBe("private, no-cache");
  });
});
