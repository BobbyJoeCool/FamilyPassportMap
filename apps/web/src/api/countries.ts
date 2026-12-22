/** Reads and changes tracked country visits through the application API. */
import { handleResponse } from "./http";

// Mirrors api/visits.ts for countries. Country codes are uppercase ISO 3166-1 alpha-2.

/** One person's full set of visited country codes, as returned by the bulk countries endpoint. */
export interface PersonCountries {
  personId: string;
  countryCodes: string[];
}

/**
 * Fetches every person's visited countries in one call (used by World Compare/List/People).
 * @returns a promise for the outcome of this operation.
 */
export function getAllCountries(): Promise<PersonCountries[]> {
  return fetch("/api/countries").then(
    /**
     * Processes the successful response from the preceding operation.
     * @param res - the response used to send status, headers, or a body.
     * @returns the processed response passed to the next operation.
     */
    (res) => handleResponse<PersonCountries[]>(res));
}

/**
 * Fetches one person's visited country codes.
 * @param personId - the Person’s identifier.
 * @returns a promise for the Person’s visited ISO country codes.
 */
export function getVisitedCountries(personId: string): Promise<string[]> {
  return fetch(`/api/people/${personId}/countries`).then(
    /**
     * Processes the successful response from the preceding operation.
     * @param res - the response used to send status, headers, or a body.
     * @returns the processed response passed to the next operation.
     */
    (res) => handleResponse<string[]>(res));
}

/**
 * Marks a country as visited for a person. Idempotent — safe to call if already marked.
 * @param personId - the Person’s identifier.
 * @param countryCode - the ISO alpha-2 country code.
 * @returns a promise that resolves when the country is recorded.
 */
export function markCountryVisited(personId: string, countryCode: string): Promise<void> {
  return fetch(`/api/people/${personId}/countries/${countryCode}`, { method: "PUT" }).then(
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
 * Unmarks a country as visited for a person.
 * @param personId - the Person’s identifier.
 * @param countryCode - the ISO alpha-2 country code.
 * @returns a promise that resolves when the country is cleared.
 */
export function unmarkCountryVisited(personId: string, countryCode: string): Promise<void> {
  return fetch(`/api/people/${personId}/countries/${countryCode}`, { method: "DELETE" }).then(
    /**
     * Processes the successful response from the preceding operation.
     * @param res - the response used to send status, headers, or a body.
     * @returns the processed response passed to the next operation.
     */
    (res) =>
    handleResponse<void>(res),
  );
}
