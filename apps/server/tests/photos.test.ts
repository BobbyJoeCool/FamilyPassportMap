/** Verifies photos behavior with local fixtures. */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it, expect, beforeEach } from "vitest";
import sharp from "sharp";
import { shrinkOversizedPhotos } from "../src/photos.js";
import { signIn, type TestAgent } from "./helpers.js";

let api: TestAgent;

// Every test runs as a signed-in User (the database is wiped before each test).
/** Signs in the fixture account before each case. */
beforeEach(async () => {
  api = await signIn("alice");
});

/**
 * Builds a solid-color test image.
 * @param width - image width in px.
 * @param height - image height in px.
 * @param format - output format.
 * @returns the encoded image bytes.
 */
function makeImage(width: number, height: number, format: "jpeg" | "png" | "webp"): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: "#3366cc" } })
    .toFormat(format)
    .toBuffer();
}

/**
 * Creates a Person and uploads a photo for them.
 * @param image - the photo bytes.
 * @param filename - the upload's filename (its extension sets the MIME type).
 * @returns the upload response.
 */
async function uploadFor(image: Buffer, filename: string) {
  const person = await api.post("/api/people").send({ name: "Alice", colorHex: "#ff0000" });
  return api.post(`/api/people/${person.body.id}/photo`).attach("photo", image, filename);
}

/** Groups checks for photo upload shrinking. */
describe("Photo upload shrinking", () => {
  /** Verifies that the server shrinks a large JPEG to a 256×256 JPEG. */
  it("shrinks a large JPEG to a 256×256 JPEG", async () => {
    const res = await uploadFor(await makeImage(1200, 800, "jpeg"), "big.jpg");
    expect(res.status).toBe(200);

    const served = await api.get(`/${res.body.profilePicturePath}`).responseType("blob");
    expect(served.status).toBe(200);
    const meta = await sharp(served.body as Buffer).metadata();
    expect(meta).toMatchObject({ width: 256, height: 256, format: "jpeg" });
  });

  /**
   * Verifies that the server keeps a the supplied value upload in its original format and extension.
   * @param format - the image format being tested.
   * @param filename - the upload’s generated filename.
   */
  it.each([
    ["png", "big.png"],
    ["webp", "big.webp"],
  ] as const)("keeps a %s upload in its original format and extension", async (format, filename) => {
    const res = await uploadFor(await makeImage(900, 1400, format), filename);
    expect(res.status).toBe(200);
    expect(res.body.profilePicturePath).toMatch(new RegExp(`\\.${format}$`));

    const served = await api.get(`/${res.body.profilePicturePath}`).responseType("blob");
    const meta = await sharp(served.body as Buffer).metadata();
    expect(meta).toMatchObject({ width: 256, height: 256, format });
  });

  /** Verifies that the server stores a photo in the format its extension says, even if the bytes are another format. */
  it("stores a photo in the format its extension says, even if the bytes are another format", async () => {
    // PNG bytes sent as image/jpeg: the stored file is named .jpg, so it must be a real JPEG.
    const res = await uploadFor(await makeImage(600, 600, "png"), "mislabelled.jpg");
    expect(res.status).toBe(200);
    expect(res.body.profilePicturePath).toMatch(/\.jpg$/);

    const served = await api.get(`/${res.body.profilePicturePath}`).responseType("blob");
    expect(await sharp(served.body as Buffer).metadata()).toMatchObject({ width: 256, height: 256, format: "jpeg" });
  });

  /** Verifies that the server still rejects a non-image upload. */
  it("still rejects a non-image upload", async () => {
    const res = await uploadFor(Buffer.from("not an image"), "notes.txt");
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Photo must be JPEG, PNG, or WebP.");
  });

  /** Verifies that the server rejects bytes that claim to be an image but aren't. */
  it("rejects bytes that claim to be an image but aren't", async () => {
    const res = await uploadFor(Buffer.from("definitely not a jpeg"), "fake.jpg");
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Photo couldn't be read as an image.");
  });
});

/** Groups checks for shrinking photos uploaded before Phase 12. */
describe("Shrinking photos uploaded before Phase 12", () => {
  /** Verifies that the server shrinks oversized photos in place, leaves small ones alone, and is a no-op the second time. */
  it("shrinks oversized photos in place, leaves small ones alone, and is a no-op the second time", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "fpm-photos-"));
    const big = path.join(dir, "big.jpg");
    const tall = path.join(dir, "tall.png");
    const small = path.join(dir, "small.png");
    await fs.writeFile(big, await makeImage(1000, 500, "jpeg"));
    await fs.writeFile(tall, await makeImage(200, 300, "png"));
    await fs.writeFile(small, await makeImage(100, 100, "png"));
    const smallBefore = await fs.readFile(small);

    expect(await shrinkOversizedPhotos(dir)).toBe(2);

    expect(await sharp(big).metadata()).toMatchObject({ width: 256, height: 256, format: "jpeg" });
    expect(await sharp(tall).metadata()).toMatchObject({ width: 256, height: 256, format: "png" });
    expect(await fs.readFile(small)).toEqual(smallBefore);

    expect(await shrinkOversizedPhotos(dir)).toBe(0);
    await fs.rm(dir, { recursive: true, force: true });
  });
});
