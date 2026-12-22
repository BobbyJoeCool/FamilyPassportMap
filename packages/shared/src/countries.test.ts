/** Verifies countries behavior in isolation. */
import { describe, it, expect } from "vitest";
import {
  CONTINENTS,
  COUNTRIES,
  COUNTRY_CODES,
  ISO_NUMERIC_TO_ALPHA2,
  countriesByContinent,
  type Continent,
} from "./countries.js";

/** Groups checks for COUNTRIES. */
describe("COUNTRIES", () => {
  /** Verifies that the shared contract has the 193 UN members plus the 2 observer states. */
  it("has the 193 UN members plus the 2 observer states", () => {
    expect(COUNTRIES).toHaveLength(195);
  });

  /** Verifies that the shared contract gives every country a unique alpha-2, alpha-3 and numeric code. */
  it("gives every country a unique alpha-2, alpha-3 and numeric code", () => {
    expect(new Set(COUNTRIES.map(
      /**
       * Extracts the place code for a lookup, list, or assertion.
       * @param c - the country or recorded call currently being inspected.
       * @returns the place code or associated lookup entry.
       */
      (c) => c.code)).size).toBe(COUNTRIES.length);
    expect(new Set(COUNTRIES.map(
      /**
       * Builds the representation for each entry.
       * @param c - the country or recorded call currently being inspected.
       * @returns the converted record or lookup entry.
       */
      (c) => c.alpha3)).size).toBe(COUNTRIES.length);
    expect(new Set(COUNTRIES.map(
      /**
       * Builds the representation for each entry.
       * @param c - the country or recorded call currently being inspected.
       * @returns the converted record or lookup entry.
       */
      (c) => c.numericCode)).size).toBe(COUNTRIES.length);
  });

  /** Verifies that the shared contract uses uppercase ISO code formats. */
  it("uses uppercase ISO code formats", () => {
    // Every entry is checked, so one malformed row fails the test with its own values.
    for (const country of COUNTRIES) {
      expect(country.code).toMatch(/^[A-Z]{2}$/);
      expect(country.alpha3).toMatch(/^[A-Z]{3}$/);
      expect(country.numericCode).toMatch(/^\d{3}$/);
    }
  });

  /** Verifies that the shared contract gives every country a display name and one of the six continents. */
  it("gives every country a display name and one of the six continents", () => {
    // Same: report the exact country whose name or continent is wrong.
    for (const country of COUNTRIES) {
      expect(country.name.trim()).not.toBe("");
      expect(CONTINENTS).toContain(country.continent);
    }
  });

  /** Verifies that the shared contract is in alphabetical order by name, so continent slices need no sorting. */
  it("is in alphabetical order by name, so continent slices need no sorting", () => {
    const names = COUNTRIES.map(
      /**
       * Builds the representation for each entry.
       * @param c - the country or recorded call currently being inspected.
       * @returns the converted record or lookup entry.
       */
      (c) => c.name);
    expect(names).toEqual([...names].sort(
      /**
       * Orders labels alphabetically.
       * @param a - the first entry in the comparison.
       * @param b - the second entry in the comparison.
       * @returns the relative order of the two entries.
       */
      (a, b) => a.localeCompare(b)));
  });

  /** Verifies that the shared contract keeps the documented continent decisions from the Phase 8 spec. */
  it("keeps the documented continent decisions from the Phase 8 spec", () => {
    /**
     * Looks up the named continent for a country code in the shared reference data.
     * @param code - the place or authorization code being processed.
     * @returns the output passed back to the caller.
     */
    const continentOf = (code: string) => COUNTRIES.find(
      /**
       * Finds the requested place code.
       * @param c - the country or recorded call currently being inspected.
       * @returns whether this is the desired entry.
       */
      (c) => c.code === code)?.continent;
    expect(continentOf("RU")).toBe("Europe");
    expect(continentOf("TR")).toBe("Asia");
    expect(continentOf("CY")).toBe("Europe");
    expect(continentOf("EG")).toBe("Africa");
    expect(continentOf("TL")).toBe("Asia");
    expect(continentOf("JM")).toBe("North America");
  });

  /** Verifies that the shared contract includes the observer states but no dependent territories. */
  it("includes the observer states but no dependent territories", () => {
    expect(COUNTRY_CODES).toContain("VA");
    expect(COUNTRY_CODES).toContain("PS");
    // Greenland, Puerto Rico, Taiwan and Kosovo are deliberately untracked.
    for (const code of ["GL", "PR", "TW", "XK"]) expect(COUNTRY_CODES).not.toContain(code);
  });
});

/** Groups checks for COUNTRY_CODES. */
describe("COUNTRY_CODES", () => {
  /** Verifies that the shared contract lists every country's alpha-2 code in COUNTRIES order. */
  it("lists every country's alpha-2 code in COUNTRIES order", () => {
    expect(COUNTRY_CODES).toEqual(COUNTRIES.map(
      /**
       * Extracts the place code for a lookup, list, or assertion.
       * @param c - the country or recorded call currently being inspected.
       * @returns the place code or associated lookup entry.
       */
      (c) => c.code));
  });
});

/** Groups checks for ISO_NUMERIC_TO_ALPHA2. */
describe("ISO_NUMERIC_TO_ALPHA2", () => {
  /** Verifies that the shared contract maps a numeric code to its alpha-2 code. */
  it("maps a numeric code to its alpha-2 code", () => {
    expect(ISO_NUMERIC_TO_ALPHA2["250"]).toBe("FR");
    expect(ISO_NUMERIC_TO_ALPHA2["840"]).toBe("US");
  });

  /** Verifies that the shared contract keeps the leading zeros world-atlas uses. */
  it("keeps the leading zeros world-atlas uses", () => {
    expect(ISO_NUMERIC_TO_ALPHA2["004"]).toBe("AF");
    expect(ISO_NUMERIC_TO_ALPHA2["4"]).toBeUndefined();
  });

  /** Verifies that the shared contract has nothing for an untracked numeric id (Taiwan, 158). */
  it("has nothing for an untracked numeric id (Taiwan, 158)", () => {
    expect(ISO_NUMERIC_TO_ALPHA2["158"]).toBeUndefined();
  });

  /** Verifies that the shared contract has exactly one entry per country. */
  it("has exactly one entry per country", () => {
    expect(Object.keys(ISO_NUMERIC_TO_ALPHA2)).toHaveLength(COUNTRIES.length);
  });
});

/** Groups checks for countriesByContinent. */
describe("countriesByContinent", () => {
  /** Verifies that the shared contract returns only that continent's countries, alphabetical. */
  it("returns only that continent's countries, alphabetical", () => {
    const europe = countriesByContinent("Europe");
    expect(europe.length).toBeGreaterThan(0);
    expect(europe.every(
      /**
       * Checks that the Europe lookup contains only European countries.
       * @param c - a country returned for Europe.
       * @returns true when the country is assigned to Europe.
       */
      (c) => c.continent === "Europe")).toBe(true);
    expect(europe.map(
      /**
       * Builds the representation for each entry.
       * @param c - the country or recorded call currently being inspected.
       * @returns the converted record or lookup entry.
       */
      (c) => c.name)).toEqual([...europe.map(
      /**
       * Builds the representation for each entry.
       * @param c - the country or recorded call currently being inspected.
       * @returns the converted record or lookup entry.
       */
      (c) => c.name)].sort(
      /**
       * Orders labels alphabetically.
       * @param a - the first entry in the comparison.
       * @param b - the second entry in the comparison.
       * @returns the relative order of the two entries.
       */
      (a, b) => a.localeCompare(b)));
  });

  /** Verifies that the shared contract splits every country into exactly one continent. */
  it("splits every country into exactly one continent", () => {
    // Sum each continent's slice: together they must cover the whole list once.
    const total = CONTINENTS.reduce(
      /**
       * Accumulates the tooltip, marker, or test values for the current collection.
       * @param sum - the accumulated numeric value.
       * @param continent - the continent containing the country.
       * @returns the computed numeric value.
       */
      (sum, continent) => sum + countriesByContinent(continent).length, 0);
    expect(total).toBe(COUNTRIES.length);
  });

  /** Verifies that the shared contract returns an empty list for a continent that isn't tracked. */
  it("returns an empty list for a continent that isn't tracked", () => {
    expect(countriesByContinent("Antarctica" as Continent)).toEqual([]);
  });
});
