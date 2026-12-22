/** Verifies visits behavior with local fixtures. */
import { describe, it, expect, beforeEach } from "vitest";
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
  const res = await api
    .post("/api/people")
    .send({ name: "Alice", colorHex: "#3366cc" });
  personId = res.body.id;
});

/** Groups checks for per-person visits. */
describe("Per-person visits", () => {
  /** Verifies that GET /api/people/:id/visits returns empty array initially. */
  it("GET /api/people/:id/visits returns empty array initially", async () => {
    const res = await api.get(`/api/people/${personId}/visits`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  /** Verifies that PUT /api/people/:id/visits/:stateCode marks a state visited. */
  it("PUT /api/people/:id/visits/:stateCode marks a state visited", async () => {
    const put = await api.put(`/api/people/${personId}/visits/CA`);
    expect(put.status).toBe(204);

    const get = await api.get(`/api/people/${personId}/visits`);
    expect(get.body).toEqual(["CA"]);
  });

  /** Verifies that PUT is idempotent — marking the same state twice succeeds. */
  it("PUT is idempotent — marking the same state twice succeeds", async () => {
    await api.put(`/api/people/${personId}/visits/NY`);
    const res = await api.put(`/api/people/${personId}/visits/NY`);
    expect(res.status).toBe(204);

    const get = await api.get(`/api/people/${personId}/visits`);
    expect(get.body).toEqual(["NY"]);
  });

  /** Verifies that PUT normalizes state code to uppercase. */
  it("PUT normalizes state code to uppercase", async () => {
    const res = await api.put(`/api/people/${personId}/visits/ca`);
    expect(res.status).toBe(204);

    const get = await api.get(`/api/people/${personId}/visits`);
    expect(get.body).toEqual(["CA"]);
  });

  /** Verifies that PUT rejects invalid state code. */
  it("PUT rejects invalid state code", async () => {
    const res = await api.put(`/api/people/${personId}/visits/ZZ`);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/unknown state/i);
  });

  /** Verifies that PUT returns 404 for nonexistent person. */
  it("PUT returns 404 for nonexistent person", async () => {
    const res = await api.put("/api/people/nonexistent/visits/CA");
    expect(res.status).toBe(404);
  });

  /** Verifies that DELETE /api/people/:id/visits/:stateCode unmarks a state. */
  it("DELETE /api/people/:id/visits/:stateCode unmarks a state", async () => {
    await api.put(`/api/people/${personId}/visits/CA`);

    const del = await api.delete(`/api/people/${personId}/visits/CA`);
    expect(del.status).toBe(204);

    const get = await api.get(`/api/people/${personId}/visits`);
    expect(get.body).toEqual([]);
  });

  /** Verifies that DELETE is idempotent — removing an unvisited state succeeds. */
  it("DELETE is idempotent — removing an unvisited state succeeds", async () => {
    const res = await api.delete(`/api/people/${personId}/visits/TX`);
    expect(res.status).toBe(204);
  });

  /** Verifies that DELETE returns 404 for nonexistent person. */
  it("DELETE returns 404 for nonexistent person", async () => {
    const res = await api.delete("/api/people/nonexistent/visits/CA");
    expect(res.status).toBe(404);
  });

  /** Verifies that GET returns 404 for nonexistent person. */
  it("GET returns 404 for nonexistent person", async () => {
    const res = await api.get("/api/people/nonexistent/visits");
    expect(res.status).toBe(404);
  });
});

/** Groups checks for bulk visits. */
describe("Bulk visits", () => {
  /** Verifies that GET /api/visits returns empty array with no visits. */
  it("GET /api/visits returns empty array with no visits", async () => {
    const res = await api.get("/api/visits");
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  /** Verifies that GET /api/visits groups visits by person. */
  it("GET /api/visits groups visits by person", async () => {
    const bob = await api
      .post("/api/people")
      .send({ name: "Bob", colorHex: "#00ff00" });

    await api.put(`/api/people/${personId}/visits/CA`);
    await api.put(`/api/people/${personId}/visits/NY`);
    await api.put(`/api/people/${bob.body.id}/visits/TX`);

    const res = await api.get("/api/visits");
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);

    const aliceVisits = res.body.find(
      /**
       * Finds the rows belonging to the Person.
       * @param v - the visit row being inspected.
       * @returns whether this is the desired entry.
       */
      (v: { personId: string }) => v.personId === personId);
    const bobVisits = res.body.find(
      /**
       * Finds the rows belonging to the Person.
       * @param v - the visit row being inspected.
       * @returns whether this is the desired entry.
       */
      (v: { personId: string }) => v.personId === bob.body.id);

    expect(aliceVisits.stateCodes).toHaveLength(2);
    expect(aliceVisits.stateCodes).toContain("CA");
    expect(aliceVisits.stateCodes).toContain("NY");
    expect(bobVisits.stateCodes).toEqual(["TX"]);
  });
});
