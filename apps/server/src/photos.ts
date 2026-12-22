/** Avatar storage, image processing, and reconciliation with Person records. */
import fs from "node:fs/promises";
import path from "node:path";
import sharp, { type FormatEnum } from "sharp";
import { UPLOADS_DIR } from "./env.js";
import { prisma } from "./db.js";

/** Profile photos are stored as squares of this many pixels per side. */
export const AVATAR_SIZE_PX = 256;

/**
 * The stored `profilePicturePath` for a photo file: relative to the server root, so it doubles
 * as the photo's URL path and must match the "/uploads" mount in app.ts.
 * @param fileName - the photo's file name inside the uploads folder.
 * @returns the path to store on the Person ("uploads/<file>").
 */
export function storedPhotoPath(fileName: string): string {
  return `uploads/${fileName}`;
}

/**
 * Where a stored photo lives on disk. Only the file name is trusted, so a stored path (or a
 * requested one) can never point outside the uploads folder.
 * @param storedPath - a stored path ("uploads/<file>") or a bare file name.
 * @returns the absolute path inside `UPLOADS_DIR`.
 */
export function photoFileOnDisk(storedPath: string): string {
  return path.join(UPLOADS_DIR, path.basename(storedPath));
}

/** The image format each stored extension promises (uploads are named by MIME type). */
const FORMAT_BY_EXTENSION: Record<string, keyof FormatEnum> = {
  ".jpg": "jpeg",
  ".jpeg": "jpeg",
  ".png": "png",
  ".webp": "webp",
};

/**
 * Shrinks a photo file in place to an `AVATAR_SIZE_PX` square: rotated upright per its EXIF
 * orientation, center-cropped, and re-encoded in the format its EXTENSION names, so the path
 * never changes and the bytes always match the name (a PNG uploaded as image/jpeg is stored
 * as a real JPEG). Metadata (including any GPS location) is dropped by the re-encode.
 * @param filePath - absolute path of the photo on disk.
 * @throws if the file isn't a readable image.
 */
export async function shrinkPhoto(filePath: string): Promise<void> {
  // Read fully into memory first so sharp isn't reading the file we're about to overwrite.
  const input = await fs.readFile(filePath);
  const resized = sharp(input)
    .rotate()
    .resize(AVATAR_SIZE_PX, AVATAR_SIZE_PX, { fit: "cover", position: "centre" });
  const format = FORMAT_BY_EXTENSION[path.extname(filePath).toLowerCase()];
  // A known extension decides the format; an unknown one keeps whatever the bytes already are.
  const output = await (format ? resized.toFormat(format) : resized).toBuffer();
  await fs.writeFile(filePath, output);
}

/**
 * One-time-in-effect cleanup for photos uploaded before uploads were shrunk: shrinks every
 * image in `dir` that is larger than `AVATAR_SIZE_PX` on either side. Safe to run on every
 * startup — once everything is small, it changes nothing.
 * @param dir - the uploads directory.
 * @returns how many files were shrunk.
 */
export async function shrinkOversizedPhotos(dir: string): Promise<number> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  let shrunk = 0;

  // Check every regular file; anything sharp can't read (stray non-image files) is skipped.
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const filePath = path.join(dir, entry.name);

    let width: number | undefined;
    let height: number | undefined;
    try {
      ({ width, height } = await sharp(await fs.readFile(filePath)).metadata());
    } catch {
      continue;
    }

    // Only photos bigger than an avatar on either side need work; small ones stay untouched.
    if ((width ?? 0) > AVATAR_SIZE_PX || (height ?? 0) > AVATAR_SIZE_PX) {
      await shrinkPhoto(filePath);
      shrunk += 1;
    }
  }

  return shrunk;
}

/**
 * Deletes a Person's stored photo file, if they had one. Best-effort cleanup that never throws:
 * it runs after the database change is already committed, so a failure here is logged rather
 * than reported as if the whole operation failed. A file that's already gone is fine.
 * @param profilePicturePath - the Person's stored path ("uploads/<file>"), or null.
 * @returns whether the file was absent or successfully removed for a provided path.
 */
export async function deletePhotoFile(profilePicturePath: string | null): Promise<boolean> {
  // No photo on record: nothing to delete.
  if (!profilePicturePath) return false;
  const filePath = photoFileOnDisk(profilePicturePath);
  try {
    await fs.rm(filePath, { force: true });
    return true;
  } catch (error) {
    console.error(`Couldn't delete photo file ${filePath}:`, error);
    return false;
  }
}

/**
 * Cleans up a formerly referenced photo after the record change commits. Another Person
 * may still reference the same legacy file. Boot reconciliation retries filesystem failures.
 * @param storedPath - the former photo path, or null.
 */
export async function deleteUnreferencedPhoto(storedPath: string | null): Promise<void> {
  if (!storedPath) return;
  try {
    const referenced = await prisma.person.findFirst({ where: { profilePicturePath: storedPath }, select: { id: true } });
    if (!referenced) await deletePhotoFile(storedPath);
  } catch (error) {
    console.error("Checking photo references for cleanup failed:", error);
  }
}

/**
 * Removes unused managed files before the single server starts accepting uploads. Matching
 * UUID filenames identifies this application's uploads and preserves unrelated directory entries.
 * Warns and leaves all files in place if no database photo reference matches a managed file.
 * @returns the number of managed files removed.
 * @throws if the database references or upload directory cannot be read.
 */
export async function reconcileOrphanedPhotos(): Promise<number> {
  const [people, entries] = await Promise.all([
    prisma.person.findMany({ where: { profilePicturePath: { not: null } }, select: { profilePicturePath: true } }),
    fs.readdir(UPLOADS_DIR, { withFileTypes: true }),
  ]);
  const referenced = new Set(people.map(
    /**
     * Resolves a Person's stored photo path to the name used in the uploads directory.
     * @param props - the Person's selected photo path.
     * @returns the referenced filename.
     */
    ({ profilePicturePath }) => path.basename(profilePicturePath ?? "")));
  const managedFile = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}\.(?:jpe?g|png|webp)$/i;
  const managedEntries = entries.filter(
    /**
     * Identifies regular files named by the upload code, excluding directories and symlinks.
     * @param entry - an item from the uploads directory.
     * @returns whether the file is eligible for reconciliation.
     */
    (entry) => entry.isFile() && managedFile.test(entry.name));
  if (managedEntries.length === 0) return 0;

  // An empty or unrelated database can make every existing upload look abandoned.
  const hasMatchingReference = managedEntries.some(
    /**
     * Checks whether a database photo reference points to this managed file.
     * @param entry - a managed file in the uploads directory.
     * @returns whether a Person references the file.
     */
    (entry) => referenced.has(entry.name));
  if (!hasMatchingReference) {
    console.warn("Skipping orphaned photo cleanup: no database photo references match the uploads directory. Check DATABASE_URL and DATA_DIR.");
    return 0;
  }

  let removed = 0;
  // No uploads are in flight during startup, so only a file with a live reference is needed.
  for (const entry of managedEntries) {
    if (referenced.has(entry.name)) continue;
    if (await deletePhotoFile(storedPhotoPath(entry.name))) removed += 1;
  }
  return removed;
}
