/** Reads and changes tracked US state visits through the application API. */
import { handleResponse } from "./http";

/** One person's full set of visited state codes, as returned by the bulk visits endpoint. */
export interface PersonVisits {
  personId: string;
  stateCodes: string[];
}

/**
 * Fetches every person's visited states in one call (used by Compare/List/People).
 * @returns a promise for the outcome of this operation.
 */
export function getAllVisits(): Promise<PersonVisits[]> {
  return fetch("/api/visits").then(
    /**
     * Processes the successful response from the preceding operation.
     * @param res - the response used to send status, headers, or a body.
     * @returns the processed response passed to the next operation.
     */
    (res) => handleResponse<PersonVisits[]>(res));
}

/**
 * Fetches one person's visited state codes.
 * @param personId - the Person’s identifier.
 * @returns a promise for the Person’s visited USPS state codes.
 */
export function getVisitedStates(personId: string): Promise<string[]> {
  return fetch(`/api/people/${personId}/visits`).then(
    /**
     * Processes the successful response from the preceding operation.
     * @param res - the response used to send status, headers, or a body.
     * @returns the processed response passed to the next operation.
     */
    (res) => handleResponse<string[]>(res));
}

/**
 * Marks a state as visited for a person. Idempotent — safe to call if already marked.
 * @param personId - the Person’s identifier.
 * @param stateCode - the two-letter USPS state code.
 * @returns a promise that resolves when the state is recorded.
 */
export function markVisited(personId: string, stateCode: string): Promise<void> {
  return fetch(`/api/people/${personId}/visits/${stateCode}`, { method: "PUT" }).then(
    /**
     * Processes the successful response from the preceding operation.
     * @param res - the response used to send status, headers, or a body.
     * @returns the processed response passed to the next operation.
     */
    (res) =>
    handleResponse<void>(res),
  );
}

/**
 * Unmarks a state as visited for a person.
 * @param personId - the Person’s identifier.
 * @param stateCode - the two-letter USPS state code.
 * @returns a promise that resolves when the state is cleared.
 */
export function unmarkVisited(personId: string, stateCode: string): Promise<void> {
  return fetch(`/api/people/${personId}/visits/${stateCode}`, { method: "DELETE" }).then(
    /**
     * Processes the successful response from the preceding operation.
     * @param res - the response used to send status, headers, or a body.
     * @returns the processed response passed to the next operation.
     */
    (res) =>
    handleResponse<void>(res),
  );
}
