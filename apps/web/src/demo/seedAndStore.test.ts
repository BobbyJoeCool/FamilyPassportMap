/** Verifies seed and store behavior in isolation. */
import { describe, expect, it } from "vitest";
import { COUNTRIES, COUNTRY_CODES, CONTINENTS, hexColorSchema, US_STATE_CODES } from "@familypassportmap/shared";
import { DEMO_SEED, stampAvatarSvg } from "./seed";
import { createStore } from "./store";

/** Groups checks for the demo seed. */
describe("the demo seed", () => {
  /** Verifies that the guest demo has four People with distinct names and hex colors. */
  it("has four People with distinct names and hex colors", () => {
    expect(DEMO_SEED.people.map(
      /**
       * Builds the representation for each entry.
       * @param person - the Person being displayed or modified.
       * @returns the converted record or lookup entry.
       */
      (person) => person.name)).toEqual(["Homer", "Marge", "Bart", "Lisa"]);
    const colors = DEMO_SEED.people.map(
      /**
       * Builds the representation for each entry.
       * @param person - the Person being displayed or modified.
       * @returns the converted record or lookup entry.
       */
      (person) => person.colorHex);
    // Every color passes the same rule the API enforces, and no two People share one.
    for (const color of colors) expect(hexColorSchema.safeParse(color).success).toBe(true);
    expect(new Set(colors).size).toBe(colors.length);
  });

  /** Verifies that the guest demo has exactly one Primary Person, Homer. */
  it("has exactly one Primary Person, Homer", () => {
    expect(DEMO_SEED.people.filter(
      /**
       * Finds the seed entries that would be designated as the guest.
       * @param person - a Person in the demo seed.
       * @returns true when the Person is marked primary.
       */
      (person) => person.isPrimary).map(
      /**
       * Builds the representation for each entry.
       * @param person - the Person being displayed or modified.
       * @returns the converted record or lookup entry.
       */
      (person) => person.name)).toEqual(["Homer"]);
  });

  /** Verifies that the guest demo uses only real state and country codes, with no repeats. */
  it("uses only real state and country codes, with no repeats", () => {
    // Each Person's codes must exist in the shared reference data and be unique for them.
    for (const person of DEMO_SEED.people) {
      for (const code of person.states) expect(US_STATE_CODES).toContain(code);
      for (const code of person.countries) expect(COUNTRY_CODES).toContain(code);
      expect(new Set(person.states).size).toBe(person.states.length);
      expect(new Set(person.countries).size).toBe(person.countries.length);
    }
  });

  /** Verifies that the guest demo gives You about 20 states and 8 countries, and everyone else fewer. */
  it("gives You about 20 states and 8 countries, and everyone else fewer", () => {
    const [you, ...others] = DEMO_SEED.people;
    expect(you.states).toHaveLength(20);
    expect(you.countries).toHaveLength(8);
    // Nobody out-travels "You", so the US map opens on the fullest map.
    for (const other of others) {
      expect(other.states.length).toBeLessThan(you.states.length);
      expect(other.countries.length).toBeLessThan(you.countries.length);
    }
  });

  /** Verifies that the guest demo covers every continent between them, with overlap for Compare. */
  it("covers every continent between them, with overlap for Compare", () => {
    const continentOf = new Map(COUNTRIES.map(
      /**
       * Extracts the place code for a lookup, list, or assertion.
       * @param country - the country reference or visit being processed.
       * @returns the place code or associated lookup entry.
       */
      (country) => [country.code, country.continent]));
    const visited = new Set(DEMO_SEED.people.flatMap(
      /**
       * Builds the representation for each entry.
       * @param person - the Person being displayed or modified.
       * @returns the converted record or lookup entry.
       */
      (person) => person.countries.map(
      /**
       * Builds the representation for each entry.
       * @param code - the place or authorization code being processed.
       * @returns the converted record or lookup entry.
       */
      (code) => continentOf.get(code))));
    expect([...visited].sort()).toEqual([...CONTINENTS].sort());
    // At least one state that everyone has visited.
    const [first, ...rest] = DEMO_SEED.people;
    expect(first.states.some(
      /**
       * Checks whether the first Person visited a state that everyone else also visited.
       * @param code - a state the first Person visited.
       * @returns true when the visit is shared by every remaining Person.
       */
      (code) => rest.every(
      /**
       * Checks one Person's contribution to an all-People visit.
       * @param person - a demo Person other than the first.
       * @returns true when the Person visited the state under comparison.
       */
      (person) => person.states.includes(code)))).toBe(true);
  });

  /** Verifies that the guest demo bundles only original SVG avatars. */
  it("bundles only original SVG avatars", () => {
    const photos = DEMO_SEED.people.flatMap(
      /**
       * Builds the representation for each entry.
       * @param person - the Person being displayed or modified.
       * @returns the converted record or lookup entry.
       */
      (person) => (person.photo ? [person.photo] : []));
    expect(photos.length).toBeGreaterThan(0);
    for (const photo of photos) {
      expect(photo.type).toBe("image/svg+xml");
      expect(photo.contents.startsWith("<svg")).toBe(true);
    }
    expect(stampAvatarSvg("Q", "#123456")).toContain(">Q</text>");
  });
});

/** Groups checks for createStore. */
describe("createStore", () => {
  /** Verifies that the guest demo loads the seed with Homer as You and photos in the photo store. */
  it("loads the seed with Homer as You and photos in the photo store", () => {
    const store = createStore(DEMO_SEED);
    expect(store.people.map(
      /**
       * Builds the representation for each entry.
       * @param person - the Person being displayed or modified.
       * @returns the converted record or lookup entry.
       */
      (person) => person.name)).toEqual(["Homer", "Marge", "Bart", "Lisa"]);
    expect(store.people.find(
      /**
       * Finds the record with the matching identifier.
       * @param person - the Person being displayed or modified.
       * @returns whether this is the desired entry.
       */
      (person) => person.id === store.primaryPersonId)?.name).toBe("Homer");
    const marge = store.people[1];
    expect(marge.profilePicturePath).toBe("uploads/demo-seed-marge.svg");
    expect(store.photos.get("demo-seed-marge.svg")?.type).toBe("image/svg+xml");
    expect([...store.states.get(store.primaryPersonId)!]).toHaveLength(20);
  });

  /** Verifies that the guest demo lists the seed oldest first with distinct times. */
  it("lists the seed oldest first with distinct times", () => {
    const times = createStore(DEMO_SEED).people.map(
      /**
       * Builds the representation for each entry.
       * @param person - the Person being displayed or modified.
       * @returns the converted record or lookup entry.
       */
      (person) => Date.parse(person.createdAt));
    expect([...times].sort(
      /**
       * Orders the current entries for consistent display.
       * @param a - the first entry in the comparison.
       * @param b - the second entry in the comparison.
       * @returns the relative order of the two entries.
       */
      (a, b) => a - b)).toEqual(times);
    expect(new Set(times).size).toBe(times.length);
  });

  /** Verifies that the guest demo starts over: a new store doesn't see changes made to an old one. */
  it("starts over: a new store doesn't see changes made to an old one", () => {
    const first = createStore(DEMO_SEED);
    first.people.pop();
    first.states.get(first.primaryPersonId)!.clear();
    first.photos.clear();

    const second = createStore(DEMO_SEED);
    expect(second.people).toHaveLength(4);
    expect(second.states.get(second.primaryPersonId)!.size).toBe(20);
    expect(second.photos.size).toBe(2);
    // The seed itself is untouched too.
    expect(DEMO_SEED.people[0].states).toHaveLength(20);
  });

  /** Verifies that the guest demo refuses a seed without exactly one Primary Person. */
  it("refuses a seed without exactly one Primary Person", () => {
    const person = { name: "A", colorHex: "#000000", states: [], countries: [] };
    expect(
      /**
       * Runs the assertion or operation expected to throw.
       * @returns the output passed back to the caller.
       */
      () => createStore({ people: [person] })).toThrow(/exactly one Primary Person/);
    expect(/** Runs the assertion or operation expected to throw. @returns the output passed back to the caller. */ () =>
      createStore({ people: [{ ...person, isPrimary: true }, { ...person, isPrimary: true }] }),
    ).toThrow(/found 2/);
  });
});
