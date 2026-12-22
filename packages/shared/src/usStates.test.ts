/** Verifies US states behavior in isolation. */
import { describe, it, expect } from "vitest";
import { FIPS_TO_USPS, US_STATES, US_STATE_CODES } from "./usStates.js";

/** Groups checks for US_STATES. */
describe("US_STATES", () => {
  /** Verifies that the shared contract has exactly the 50 states, with no DC or territories. */
  it("has exactly the 50 states, with no DC or territories", () => {
    expect(US_STATES).toHaveLength(50);
    for (const code of ["DC", "PR", "GU", "VI", "AS", "MP"]) expect(US_STATE_CODES).not.toContain(code);
  });

  /** Verifies that the shared contract gives every state a unique two-letter code and a unique name. */
  it("gives every state a unique two-letter code and a unique name", () => {
    expect(new Set(US_STATE_CODES).size).toBe(50);
    expect(new Set(US_STATES.map(
      /**
       * Builds the representation for each entry.
       * @param s - the state reference or code being inspected.
       * @returns the converted record or lookup entry.
       */
      (s) => s.name)).size).toBe(50);
    // Each code is checked on its own, so a bad one shows up by value.
    for (const state of US_STATES) {
      expect(state.code).toMatch(/^[A-Z]{2}$/);
      expect(state.name.trim()).not.toBe("");
    }
  });

  /** Verifies that the shared contract is in alphabetical order by name (the List page relies on it). */
  it("is in alphabetical order by name (the List page relies on it)", () => {
    const names = US_STATES.map(
      /**
       * Builds the representation for each entry.
       * @param s - the state reference or code being inspected.
       * @returns the converted record or lookup entry.
       */
      (s) => s.name);
    expect(names).toEqual([...names].sort(
      /**
       * Orders labels alphabetically.
       * @param a - the first entry in the comparison.
       * @param b - the second entry in the comparison.
       * @returns the relative order of the two entries.
       */
      (a, b) => a.localeCompare(b)));
  });

  /** Verifies that the shared contract finds a state by code and by name. */
  it("finds a state by code and by name", () => {
    expect(US_STATES.find(
      /**
       * Finds the requested place code.
       * @param s - the state reference or code being inspected.
       * @returns whether this is the desired entry.
       */
      (s) => s.code === "WI")?.name).toBe("Wisconsin");
    expect(US_STATES.find(
      /**
       * Finds the requested name or label.
       * @param s - the state reference or code being inspected.
       * @returns whether this is the desired entry.
       */
      (s) => s.name === "New Mexico")?.code).toBe("NM");
  });
});

/** Groups checks for US_STATE_CODES. */
describe("US_STATE_CODES", () => {
  /** Verifies that the shared contract lists every state's code in US_STATES order. */
  it("lists every state's code in US_STATES order", () => {
    expect(US_STATE_CODES).toEqual(US_STATES.map(
      /**
       * Extracts the place code for a lookup, list, or assertion.
       * @param s - the state reference or code being inspected.
       * @returns the place code or associated lookup entry.
       */
      (s) => s.code));
  });
});

/** Groups checks for FIPS_TO_USPS. */
describe("FIPS_TO_USPS", () => {
  /** Verifies that the shared contract maps every state, and only states, from its FIPS code. */
  it("maps every state, and only states, from its FIPS code", () => {
    expect(new Set(Object.values(FIPS_TO_USPS))).toEqual(new Set(US_STATE_CODES));
    expect(Object.keys(FIPS_TO_USPS)).toHaveLength(50);
  });

  /** Verifies that the shared contract uses zero-padded two-digit FIPS codes, as us-atlas does. */
  it("uses zero-padded two-digit FIPS codes, as us-atlas does", () => {
    expect(FIPS_TO_USPS["06"]).toBe("CA");
    expect(FIPS_TO_USPS["6"]).toBeUndefined();
    expect(Object.keys(FIPS_TO_USPS).every(
      /**
       * Checks that the atlas id preserves leading zeros.
       * @param fips - a key in the FIPS-to-USPS lookup.
       * @returns true for a two-digit FIPS string.
       */
      (fips) => /^\d{2}$/.test(fips))).toBe(true);
  });

  /** Verifies that the shared contract has nothing for DC (11) or Puerto Rico (72). */
  it("has nothing for DC (11) or Puerto Rico (72)", () => {
    expect(FIPS_TO_USPS["11"]).toBeUndefined();
    expect(FIPS_TO_USPS["72"]).toBeUndefined();
  });
});
