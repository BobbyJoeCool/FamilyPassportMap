/** Account deletion and its post-commit photo cleanup. */
import { listOwnedPeople, signedInActor, type Actor } from "./access.js";
import { prisma } from "./db.js";
import { deleteUnreferencedPhoto } from "./photos.js";

/**
 * Permanently deletes the actor's account and everything in it: every Person they own (and so
 * those People's state and country visits), their sessions, and the User. One transaction, so
 * it either all goes or none of it does; the schema's cascades remove the rows hanging off the
 * User. The owned People's unreferenced files are removed after the commit. Startup retries
 * filesystem cleanup if removal fails.
 * @param actor - the acting User.
 * @throws if nobody is signed in (the route sits behind requireUser).
 */
export async function deleteAccount(actor: Actor | null): Promise<void> {
  const owner = signedInActor(actor, "deleteAccount");
  const photoPaths = await prisma.$transaction(
    /**
     * Checks or updates photo references in the same transaction as the Person or account change.
     * @param tx - the Prisma client for the active transaction.
     * @returns the committed record or business-rule outcome.
     */
    async (tx) => {
    // Read the photos inside the transaction, so a photo uploaded mid-delete isn't missed.
    const people = await listOwnedPeople(owner, tx);
    // The owned People go by the schema's Owner cascade rather than a separate delete: "every
    // Person this User owns" is exactly what ADR 0002's Owner relation means, so the policy
    // and the cascade can't disagree. deleteMany, so a second simultaneous delete is a no-op.
    await tx.user.deleteMany({ where: { id: owner.userId } });
    return people.map(
      /**
       * Collects stored avatar paths for reference checks or cleanup.
       * @param person - the Person being displayed or modified.
       * @returns the photo’s stored path or resolved filename.
       */
      (person) => person.profilePicturePath);
  });

  // Another Person may still use a file shared by more than one legacy record.
  for (const photoPath of new Set(photoPaths)) await deleteUnreferencedPhoto(photoPath);
}
