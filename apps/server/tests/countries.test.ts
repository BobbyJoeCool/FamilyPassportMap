/** Verifies countries behavior with local fixtures. */
import { describe, it, expect, beforeEach } from "vitest";
import {
  COUNTRIES,
  COUNTRY_CODES,
  CONTINENTS,
  ISO_NUMERIC_TO_ALPHA2,
} from "@familypassportmap/shared";
import { signIn, type TestAgent } from "./helpers.js";

let api: TestAgent;

// Every test runs as a signed-in User (the database is wiped before each test).
/** Signs in the fixture account before each case. */
beforeEach(async () => {
  api = await signIn("alice");
});

let personId: string;

/** Prepares independent fixture state before each case. */
beforeEach(async () => {
  const res = await api.post("/api/people").send({ name: "Alice", colorHex: "#3366cc" });
  personId = res.body.id;
});

/** Groups checks for country reference data. */
describe("Country reference data", () => {
  /** Verifies that the server has exactly 195 countries with unique alpha-2 and numeric codes. */
  it("has exactly 195 countries with unique alpha-2 and numeric codes", () => {
    expect(COUNTRIES).toHaveLength(195);
    expect(new Set(COUNTRY_CODES).size).toBe(195);
    expect(new Set(COUNTRIES.map(
      /**
       * Builds the representation for each entry.
       * @param c - the country or recorded call currently being inspected.
       * @returns the converted record or lookup entry.
       */
      (c) => c.numericCode)).size).toBe(195);
  });

  /** Verifies that the server gives every country a unique uppercase ISO alpha-3 code for map labels. */
  it("gives every country a unique uppercase ISO alpha-3 code for map labels", () => {
    // Each code must be exactly three uppercase letters (e.g. "FRA").
    for (const country of COUNTRIES) {
      expect(country.alpha3).toMatch(/^[A-Z]{3}$/);
    }
    expect(new Set(COUNTRIES.map(
      /**
       * Builds the representation for each entry.
       * @param c - the country or recorded call currently being inspected.
       * @returns the converted record or lookup entry.
       */
      (c) => c.alpha3)).size).toBe(195);
    expect(COUNTRIES.find(
      /**
       * Finds the requested place code.
       * @param c - the country or recorded call currently being inspected.
       * @returns whether this is the desired entry.
       */
      (c) => c.code === "DE")?.alpha3).toBe("DEU");
  });

  /** Verifies that the server assigns every country to one of the 6 continents. */
  it("assigns every country to one of the 6 continents", () => {
    for (const country of COUNTRIES) {
      expect(CONTINENTS).toContain(country.continent);
    }
  });

  /** Verifies that the server bridges ISO numeric codes to alpha-2. */
  it("bridges ISO numeric codes to alpha-2", () => {
    expect(ISO_NUMERIC_TO_ALPHA2["250"]).toBe("FR");
    expect(ISO_NUMERIC_TO_ALPHA2["840"]).toBe("US");
    expect(ISO_NUMERIC_TO_ALPHA2["036"]).toBe("AU");
    // Greenland is a real ISO code but a dependent territory, so deliberately untracked.
    expect(ISO_NUMERIC_TO_ALPHA2["304"]).toBeUndefined();
  });
});

/** Groups checks for per-person countries. */
describe("Per-person countries", () => {
  /** Verifies that GET /api/people/:id/countries returns empty array initially. */
  it("GET /api/people/:id/countries returns empty array initially", async () => {
    const res = await api.get(`/api/people/${personId}/countries`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  /** Verifies that PUT /api/people/:id/countries/:countryCode marks a country visited. */
  it("PUT /api/people/:id/countries/:countryCode marks a country visited", async () => {
    const put = await api.put(`/api/people/${personId}/countries/FR`);
    expect(put.status).toBe(204);

    const get = await api.get(`/api/people/${personId}/countries`);
    expect(get.body).toEqual(["FR"]);
  });

  /** Verifies that PUT is idempotent — marking the same country twice succeeds. */
  it("PUT is idempotent — marking the same country twice succeeds", async () => {
    await api.put(`/api/people/${personId}/countries/JP`);
    const res = await api.put(`/api/people/${personId}/countries/JP`);
    expect(res.status).toBe(204);

    const get = await api.get(`/api/people/${personId}/countries`);
    expect(get.body).toEqual(["JP"]);
  });

  /** Verifies that PUT normalizes country code to uppercase. */
  it("PUT normalizes country code to uppercase", async () => {
    const res = await api.put(`/api/people/${personId}/countries/fr`);
    expect(res.status).toBe(204);

    const get = await api.get(`/api/people/${personId}/countries`);
    expect(get.body).toEqual(["FR"]);
  });

  /** Verifies that PUT rejects invalid country code. */
  it("PUT rejects invalid country code", async () => {
    const res = await api.put(`/api/people/${personId}/countries/ZZ`);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/unknown country/i);
  });

  /** Verifies that PUT rejects a real but untracked territory code. */
  it("PUT rejects a real but untracked territory code", async () => {
    const res = await api.put(`/api/people/${personId}/countries/PR`);
    expect(res.status).toBe(400);
  });

  /** Verifies that PUT returns 404 for nonexistent person. */
  it("PUT returns 404 for nonexistent person", async () => {
    const res = await api.put("/api/people/nonexistent/countries/FR");
    expect(res.status).toBe(404);
  });

  /** Verifies that DELETE /api/people/:id/countries/:countryCode unmarks a country. */
  it("DELETE /api/people/:id/countries/:countryCode unmarks a country", async () => {
    await api.put(`/api/people/${personId}/countries/FR`);

    const del = await api.delete(`/api/people/${personId}/countries/FR`);
    expect(del.status).toBe(204);

    const get = await api.get(`/api/people/${personId}/countries`);
    expect(get.body).toEqual([]);
  });

  /** Verifies that DELETE is idempotent — removing an unvisited country succeeds. */
  it("DELETE is idempotent — removing an unvisited country succeeds", async () => {
    const res = await api.delete(`/api/people/${personId}/countries/BR`);
    expect(res.status).toBe(204);
  });

  /** Verifies that DELETE returns 404 for nonexistent person. */
  it("DELETE returns 404 for nonexistent person", async () => {
    const res = await api.delete("/api/people/nonexistent/countries/FR");
    expect(res.status).toBe(404);
  });

  /** Verifies that GET returns 404 for nonexistent person. */
  it("GET returns 404 for nonexistent person", async () => {
    const res = await api.get("/api/people/nonexistent/countries");
    expect(res.status).toBe(404);
  });

  /** Verifies that deleting a person cascade-deletes their visited countries. */
  it("deleting a person cascade-deletes their visited countries", async () => {
    await api.put(`/api/people/${personId}/countries/FR`);
    await api.delete(`/api/people/${personId}`);

    const res = await api.get("/api/countries");
    expect(res.body).toEqual([]);
  });
});

/** Groups checks for countries and states are independent. */
describe("Countries and states are independent", () => {
  /** Verifies that marking the US as a visited country does not mark any states. */
  it("marking the US as a visited country does not mark any states", async () => {
    await api.put(`/api/people/${personId}/countries/US`);

    const states = await api.get(`/api/people/${personId}/visits`);
    expect(states.body).toEqual([]);
  });

  /** Verifies that marking a state does not mark the US as a visited country. */
  it("marking a state does not mark the US as a visited country", async () => {
    await api.put(`/api/people/${personId}/visits/CA`);

    const countries = await api.get(`/api/people/${personId}/countries`);
    expect(countries.body).toEqual([]);
  });
});

/** Groups checks for bulk countries. */
describe("Bulk countries", () => {
  /** Verifies that GET /api/countries returns empty array with no visits. */
  it("GET /api/countries returns empty array with no visits", async () => {
    const res = await api.get("/api/countries");
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  /** Verifies that GET /api/countries groups visited countries by person. */
  it("GET /api/countries groups visited countries by person", async () => {
    const bob = await api.post("/api/people").send({ name: "Bob", colorHex: "#00ff00" });

    await api.put(`/api/people/${personId}/countries/FR`);
    await api.put(`/api/people/${personId}/countries/JP`);
    await api.put(`/api/people/${bob.body.id}/countries/BR`);

    const res = await api.get("/api/countries");
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);

    const aliceCountries = res.body.find(
      /**
       * Finds the rows belonging to the Person.
       * @param v - the visit row being inspected.
       * @returns whether this is the desired entry.
       */
      (v: { personId: string }) => v.personId === personId);
    const bobCountries = res.body.find(
      /**
       * Finds the rows belonging to the Person.
       * @param v - the visit row being inspected.
       * @returns whether this is the desired entry.
       */
      (v: { personId: string }) => v.personId === bob.body.id);

    expect(aliceCountries.countryCodes).toHaveLength(2);
    expect(aliceCountries.countryCodes).toContain("FR");
    expect(aliceCountries.countryCodes).toContain("JP");
    expect(bobCountries.countryCodes).toEqual(["BR"]);
  });
});
