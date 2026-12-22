/** People CRUD, Claim, and authorized profile photo uploads. */
import { Router, type Request } from "express";
import {
  createPersonSchema,
  MAX_PEOPLE_PER_USER,
  PEOPLE_CAP_MESSAGE,
  updatePersonSchema,
  type PeopleAllowance,
} from "@familypassportmap/shared";
import {
  actorOf,
  countOwnedPeople,
  createOwnedPerson,
  findEditablePerson,
  listViewablePeople,
  requireEditablePerson,
  requireOwnedPerson,
} from "../access.js";
import { claimPerson, deletePersonUnlessPrimary } from "../primaryPerson.js";
import { prisma } from "../db.js";
import { toPersonResponse } from "../personResponse.js";
import { deletePhotoFile, deleteUnreferencedPhoto, shrinkPhoto, storedPhotoPath } from "../photos.js";
import { receivePhoto } from "../uploads.js";

/** Router for `/api/people` — CRUD for family members plus profile-photo upload. */
export const peopleRouter = Router();

/**
 * The signed-in User's Primary Person id, for marking "You" in responses.
 * @param req - the request (after requireUser).
 * @returns the id, or null before the welcome step.
 */
function primaryPersonIdOf(req: Request): string | null {
  return req.user?.primaryPersonId ?? null;
}

/**
 * `GET /api/people` — list every person, oldest-added first.
 * @param req - the incoming HTTP request.
 * @param res - the response used to send status, headers, or a body.
 */
peopleRouter.get("/", async (req, res) => {
  const people = await listViewablePeople(actorOf(req));
  res.json(people.map(
    /**
     * Serializes this Person with the account’s Primary Person indicator.
     * @param person - the Person being displayed or modified.
     * @returns the converted record or lookup entry.
     */
    (person) => toPersonResponse(person, primaryPersonIdOf(req))));
});

/**
 * `GET /api/people/allowance` — how many People the User owns, against the per-User cap. The
 * People page uses it to disable adding at the cap; it counts OWNED People, which the list
 * above stops matching once Link lets a User see other Users' People.
 * @param req - the incoming HTTP request.
 * @param res - the response used to send status, headers, or a body.
 */
peopleRouter.get("/allowance", async (req, res) => {
  const allowance: PeopleAllowance = { owned: await countOwnedPeople(actorOf(req)), max: MAX_PEOPLE_PER_USER };
  res.json(allowance);
});

/**
 * `POST /api/people` — create a person from a validated `{ name, colorHex }` body.
 * @param req - the incoming HTTP request.
 * @param res - the response used to send status, headers, or a body.
 */
peopleRouter.post("/", async (req, res) => {
  const parsed = createPersonSchema.safeParse(req.body);
  // Reject the request up front if the body fails validation (missing name, bad color, etc.).
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues.map(
      /**
       * Builds the representation for each entry.
       * @param issue - the validation issue being reported.
       * @returns the converted record or lookup entry.
       */
      (issue) => issue.message).join(", ") });
    return;
  }

  // The signed-in User becomes the Owner, unless they're at the per-User cap (null).
  const person = await createOwnedPerson(actorOf(req), parsed.data);
  if (!person) {
    res.status(409).json({ error: PEOPLE_CAP_MESSAGE });
    return;
  }
  res.status(201).json(toPersonResponse(person, primaryPersonIdOf(req)));
});

/**
 * `PATCH /api/people/:id` — partially update a person's name and/or color.
 * @param req - the incoming HTTP request.
 * @param res - the response used to send status, headers, or a body.
 */
peopleRouter.patch("/:id", requireEditablePerson, async (req, res) => {
  const parsed = updatePersonSchema.safeParse(req.body);
  // Reject a body that fails validation (empty name, bad color) before touching the Person.
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues.map(
      /**
       * Builds the representation for each entry.
       * @param issue - the validation issue being reported.
       * @returns the converted record or lookup entry.
       */
      (issue) => issue.message).join(", ") });
    return;
  }

  const { id } = req.params as { id: string };
  const person = await prisma.person.update({ where: { id }, data: parsed.data });
  res.json(toPersonResponse(person, primaryPersonIdOf(req)));
});

/**
 * `DELETE /api/people/:id` — remove a person (their visited states cascade-delete with them).
 * @param req - the incoming HTTP request.
 * @param res - the response used to send status, headers, or a body.
 */
peopleRouter.delete("/:id", requireEditablePerson, async (req, res) => {
  const { id } = req.params as { id: string };
  const outcome = await deletePersonUnlessPrimary(actorOf(req), id);
  // A User's Primary Person is them: it only goes when the whole account is deleted.
  if (outcome === "isPrimary") {
    res.status(409).json({ error: "This is you, so it can't be deleted. To remove it, delete your account." });
    return;
  }
  // Gone between the route guard and the transaction (e.g. deleted in another tab).
  if (outcome === "notFound") {
    res.status(404).json({ error: "Person not found" });
    return;
  }
  res.status(204).end();
});

/**
 * Stages and processes a photo after checking edit access. Swaps the path in a transaction,
 * then removes the old file when its last reference is gone.
 * @param req - the incoming HTTP request.
 * @param res - the response used to send status, headers, or a body.
 */
peopleRouter.post("/:id/photo", requireEditablePerson, async (req, res) => {
  let file: Express.Multer.File | undefined;
  try {
    file = await receivePhoto(req, res);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Upload failed" });
    return;
  }
  if (!file) {
    res.status(400).json({ error: "No photo uploaded" });
    return;
  }

  const newPath = storedPhotoPath(file.filename);
  try {
    await shrinkPhoto(file.path);
  } catch {
    await deletePhotoFile(newPath);
    res.status(400).json({ error: "Photo couldn't be read as an image." });
    return;
  }

  const { id } = req.params as { id: string };
  const replacement = await prisma.$transaction(
    /**
     * Checks or updates photo references in the same transaction as the Person or account change.
     * @param tx - the Prisma client for the active transaction.
     * @returns the committed record or business-rule outcome.
     */
    async (tx) => {
    // Editing or deleting the Person can happen while the image is processed.
    const previous = await findEditablePerson(actorOf(req), id, tx);
    if (!previous) return null;
    const person = await tx.person.update({ where: { id }, data: { profilePicturePath: newPath } });
    return { person, oldPath: previous.profilePicturePath };
  }).catch(
    /**
     * Cleans up the staged avatar before propagating the failed write.
     * @param error - the failure reported by the preceding operation.
     * @throws if the required operation cannot be completed.
     */
    async (error: unknown) => {
    await deleteUnreferencedPhoto(newPath);
    throw error;
  });

  if (!replacement) {
    await deletePhotoFile(newPath);
    res.status(404).json({ error: "Person not found" });
    return;
  }
  await deleteUnreferencedPhoto(replacement.oldPath);
  res.json(toPersonResponse(replacement.person, primaryPersonIdOf(req)));
});

/**
 * `POST /api/people/:id/claim` — "Set as me": make one of your own People your Primary
 * Person, merging your old Primary Person's visits into it (see `claimPerson`).
 * @param req - the incoming HTTP request.
 * @param res - the response used to send status, headers, or a body.
 */
peopleRouter.post("/:id/claim", requireOwnedPerson, async (req, res) => {
  const { id } = req.params as { id: string };
  const result = await claimPerson(actorOf(req), id);
  // Each outcome maps to one response: success, already you, or (raced away) not yours.
  switch (result.outcome) {
    case "claimed":
      res.json(toPersonResponse(result.person, result.person.id));
      return;
    case "alreadyPrimary":
      res.status(409).json({ error: "This is already you." });
      return;
    case "notOwned":
      res.status(404).json({ error: "Person not found" });
      return;
  }
});
