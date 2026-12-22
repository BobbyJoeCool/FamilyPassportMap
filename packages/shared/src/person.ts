/** Defines shared Person request schemas and response types. */
import { z } from "zod";

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Must be a hex color like #3366CC");

export const createPersonSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  colorHex: hexColorSchema,
});
export type CreatePersonInput = z.infer<typeof createPersonSchema>;

export const updatePersonSchema = z.object({
  name: z.string().trim().min(1, "Name is required").optional(),
  colorHex: hexColorSchema.optional(),
});
export type UpdatePersonInput = z.infer<typeof updatePersonSchema>;

// API response shape — createdAt is an ISO 8601 string over the wire, not a Date.
export interface Person {
  id: string;
  name: string;
  colorHex: string;
  profilePicturePath: string | null;
  createdAt: string;
  /** True when this Person is the signed-in User's own Primary Person ("You"). */
  isPrimary: boolean;
}

export const ALLOWED_PHOTO_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024; // 5MB, per docs/Phase-1-Data-Layer-People.md

/** Most People one User may own, counting their own Primary Person. */
export const MAX_PEOPLE_PER_USER = 10;
/** Shown by the server (409) and the People page when a User is at `MAX_PEOPLE_PER_USER`. */
export const PEOPLE_CAP_MESSAGE = `You can have up to ${MAX_PEOPLE_PER_USER} people, including yourself.`;

/** Response of `GET /api/people/allowance`: how many People the User owns, against the cap. */
export interface PeopleAllowance {
  owned: number;
  max: number;
}
