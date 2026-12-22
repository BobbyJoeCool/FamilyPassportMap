/** Wraps People, allowance, Claim, and avatar upload endpoints for the web app. */
import type { CreatePersonInput, PeopleAllowance, Person, UpdatePersonInput } from "@familypassportmap/shared";
import { handleResponse } from "./http";

/**
 * Fetches every person.
 * @returns a promise for the outcome of this operation.
 */
export function listPeople(): Promise<Person[]> {
  return fetch("/api/people").then(
    /**
     * Processes the successful response from the preceding operation.
     * @param res - the response used to send status, headers, or a body.
     * @returns the processed response passed to the next operation.
     */
    (res) => handleResponse<Person[]>(res));
}

/**
 * Fetches how many People the signed-in User owns, against the per-User cap.
 * @returns a promise for the outcome of this operation.
 */
export function getPeopleAllowance(): Promise<PeopleAllowance> {
  return fetch("/api/people/allowance").then(
    /**
     * Processes the successful response from the preceding operation.
     * @param res - the response used to send status, headers, or a body.
     * @returns the processed response passed to the next operation.
     */
    (res) => handleResponse<PeopleAllowance>(res));
}

/**
 * Creates a new person with the given name and color.
 * @param input - the incoming value or request.
 * @returns a promise for the newly saved Person.
 */
export function createPerson(input: CreatePersonInput): Promise<Person> {
  return fetch("/api/people", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).then(
    /**
     * Processes the successful response from the preceding operation.
     * @param res - the response used to send status, headers, or a body.
     * @returns the processed response passed to the next operation.
     */
    (res) => handleResponse<Person>(res));
}

/**
 * Partially updates a person's name and/or color.
 * @param id - the record identifier.
 * @param input - the incoming value or request.
 * @returns a promise for the Person with the updated name or color.
 */
export function updatePerson(id: string, input: UpdatePersonInput): Promise<Person> {
  return fetch(`/api/people/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).then(
    /**
     * Processes the successful response from the preceding operation.
     * @param res - the response used to send status, headers, or a body.
     * @returns the processed response passed to the next operation.
     */
    (res) => handleResponse<Person>(res));
}

/**
 * Deletes a person (their visited states cascade-delete with them on the server).
 * @param id - the record identifier.
 * @returns a promise for the outcome of this operation.
 */
export function deletePerson(id: string): Promise<void> {
  return fetch(`/api/people/${id}`, { method: "DELETE" }).then(
    /**
     * Processes the successful response from the preceding operation.
     * @param res - the response used to send status, headers, or a body.
     * @returns the processed response passed to the next operation.
     */
    (res) => handleResponse<void>(res));
}

/**
 * Uploads/replaces a person's profile picture.
 * @param id - the record identifier.
 * @param file - the photo or file being processed.
 * @returns a promise for the Person with the new profile picture path.
 */
export function uploadPersonPhoto(id: string, file: File): Promise<Person> {
  const formData = new FormData();
  formData.append("photo", file);
  return fetch(`/api/people/${id}/photo`, { method: "POST", body: formData }).then(
    /**
     * Processes the successful response from the preceding operation.
     * @param res - the response used to send status, headers, or a body.
     * @returns the processed response passed to the next operation.
     */
    (res) =>
    handleResponse<Person>(res),
  );
}

/**
 * "Set as me": makes one of your People your Primary Person, merging your old Primary Person's
 * visits into it (the old one is then removed).
 * @param id - the Person to Claim.
 * @returns the Claimed Person, now your Primary Person.
 */
export function claimPerson(id: string): Promise<Person> {
  return fetch(`/api/people/${id}/claim`, { method: "POST" }).then(
    /**
     * Processes the successful response from the preceding operation.
     * @param res - the response used to send status, headers, or a body.
     * @returns the processed response passed to the next operation.
     */
    (res) => handleResponse<Person>(res));
}
