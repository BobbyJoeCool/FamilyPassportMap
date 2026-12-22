/** Serves authorized country visit reads and changes for individual People and bulk views. */
import { Router } from "express";
import { COUNTRY_CODES } from "@familypassportmap/shared";
import { actorOf, requireEditablePerson, requireViewablePerson, viewablePeopleWhere } from "../access.js";
import { prisma } from "../db.js";

// Mirrors routes/visits.ts endpoint-for-endpoint, for countries instead of US states. The two
// are deliberately independent: nothing here reads or writes VisitedState.

// --- Bulk countries router: mounted at /api/countries in app.ts ---

/** Router for `/api/countries` — read-only, all people's visited countries in one call. */
export const bulkCountriesRouter = Router();

/**
 * `GET /api/countries` — every person's visited countries in one response, used by the
 * World Compare and World List views so they don't have to make one request per person.
 * @param req - the incoming HTTP request.
 * @param res - the response used to send status, headers, or a body.
 */
bulkCountriesRouter.get("/", async (req, res) => {
  const rows = await prisma.visitedCountry.findMany({
    // Only rows belonging to People the actor may view.
    where: { person: viewablePeopleWhere(actorOf(req)) },
    select: { personId: true, countryCode: true },
    orderBy: { personId: "asc" },
  });

  // Group the flat (personId, countryCode) rows into one entry per person, each holding
  // that person's full list of visited country codes.
  const grouped = new Map<string, string[]>();
  for (const row of rows) {
    let codes = grouped.get(row.personId);
    // First time we've seen this person — start a new list and register it in the map
    // before appending to it below.
    if (!codes) {
      codes = [];
      grouped.set(row.personId, codes);
    }
    codes.push(row.countryCode);
  }

  const result = Array.from(grouped,
    /**
     * Builds the destination visit row while retaining the original visit date.
     * @param props - the supplied inputs.
     * @returns the mapped visit code or record.
     */
    ([personId, countryCodes]) => ({ personId, countryCodes }));
  res.json(result);
});

// --- Per-person countries router: mounted at /api/people/:id/countries in app.ts ---

/** Router for `/api/people/:id/countries` — one person's visited countries. */
export const countriesRouter = Router({ mergeParams: true });

/**
 * `GET /api/people/:id/countries` — list one person's visited country codes.
 * @param req - the incoming HTTP request.
 * @param res - the response used to send status, headers, or a body.
 */
countriesRouter.get("/", requireViewablePerson, async (req, res) => {
  const { id } = req.params as { id: string };

  const rows = await prisma.visitedCountry.findMany({
    where: { personId: id },
    select: { countryCode: true },
  });
  res.json(rows.map(
    /**
     * Builds the representation for each entry.
     * @param row - the record or rendered row being processed.
     * @returns the mapped visit code or record.
     */
    (row) => row.countryCode));
});

/**
 * `PUT /api/people/:id/countries/:countryCode` — mark a country visited for a person.
 * @param req - the incoming HTTP request.
 * @param res - the response used to send status, headers, or a body.
 */
countriesRouter.put("/:countryCode", requireEditablePerson, async (req, res) => {
  const { id, countryCode } = req.params as { id: string; countryCode: string };
  const normalized = countryCode.toUpperCase();
  // Reject anything that isn't one of the 195 tracked ISO 3166-1 alpha-2 codes — this also
  // rejects real-but-untracked codes like dependent territories ("PR", "GL").
  if (!COUNTRY_CODES.includes(normalized)) {
    res.status(400).json({ error: "Unknown country code" });
    return;
  }

  // Idempotent: upsert so calling this twice for the same country is a no-op, not an error.
  await prisma.visitedCountry.upsert({
    where: { personId_countryCode: { personId: id, countryCode: normalized } },
    create: { personId: id, countryCode: normalized },
    update: {},
  });
  res.status(204).end();
});

/**
 * `DELETE /api/people/:id/countries/:countryCode` — unmark a country as visited for a person.
 * @param req - the incoming HTTP request.
 * @param res - the response used to send status, headers, or a body.
 */
countriesRouter.delete("/:countryCode", requireEditablePerson, async (req, res) => {
  const { id, countryCode } = req.params as { id: string; countryCode: string };

  await prisma.visitedCountry.deleteMany({
    where: { personId: id, countryCode: countryCode.toUpperCase() },
  });
  res.status(204).end();
});
