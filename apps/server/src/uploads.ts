/** Multipart parsing and disk staging for profile photo uploads. */
import crypto from "node:crypto";
import type { Request, Response } from "express";
import multer from "multer";
import { ALLOWED_PHOTO_MIME_TYPES, MAX_PHOTO_SIZE_BYTES } from "@familypassportmap/shared";
import { UPLOADS_DIR } from "./env.js";

const EXTENSION_BY_MIME_TYPE: Record<(typeof ALLOWED_PHOTO_MIME_TYPES)[number], string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const storage = multer.diskStorage({
  destination: UPLOADS_DIR,
  // Generate the filename ourselves — never derive any part of the on-disk path from
  // client-supplied input (originalname), so there's nothing to sanitize or traverse.
  /**
   * Gives an accepted file a unique name with the extension for its MIME type.
   * @param _req - the conventionally unused the incoming HTTP request.
   * @param file - the photo or file being processed.
   * @param callback - receives the result of the current operation.
   */
  filename: (_req, file, callback) => {
    const extension = EXTENSION_BY_MIME_TYPE[file.mimetype as keyof typeof EXTENSION_BY_MIME_TYPE];
    callback(null, `${crypto.randomUUID()}${extension}`);
  },
});

/**
 * Multer middleware for handling a single profile-photo upload. Rejects any file that
 * isn't an allowed image type or exceeds the configured size limit, before it's saved
 * to disk. Used by the `POST /api/people/:id/photo` route.
 */
const uploadPhoto = multer({
  storage,
  limits: { fileSize: MAX_PHOTO_SIZE_BYTES },
  /**
   * Rejects MIME types the profile photo pipeline does not support.
   * @param _req - the conventionally unused the incoming HTTP request.
   * @param file - the photo or file being processed.
   * @param callback - receives the result of the current operation.
   */
  fileFilter: (_req, file, callback) => {
    // Reject unsupported file types before multer writes anything to disk.
    if (!ALLOWED_PHOTO_MIME_TYPES.includes(file.mimetype as (typeof ALLOWED_PHOTO_MIME_TYPES)[number])) {
      callback(new Error("Photo must be JPEG, PNG, or WebP."));
      return;
    }
    callback(null, true);
  },
}).single("photo");

/**
 * Stages a single photo and exposes Multer's result as a promise for Express's async handler.
 * @param req - the authorized multipart request.
 * @param res - the Express response used by Multer.
 * @returns the staged file, or undefined for a missing file field.
 * @throws if multipart parsing or staging fails.
 */
export function receivePhoto(req: Request, res: Response): Promise<Express.Multer.File | undefined> {
  return new Promise(
    /**
     * Captures or completes the asynchronous operation’s result.
     * @param resolve - completes the pending promise.
     * @param reject - rejects the pending promise with a failure.
     */
    (resolve, reject) => {
    uploadPhoto(req, res,
      /**
       * Completes the upload promise with Multer’s staged file or parsing error.
       * @param error - the failure reported by the preceding operation.
       */
      (error: unknown) => {
      if (error) reject(error);
      else resolve(req.file);
    });
  });
}
