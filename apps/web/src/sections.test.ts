/** Verifies sections behavior in isolation. */
import { describe, it, expect } from "vitest";
import { SECTION_TABS, parseSectionPath } from "./sections";

/** Groups checks for parseSectionPath. */
describe("parseSectionPath", () => {
  /** Verifies that the component reads the section and tab from a section route. */
  it("reads the section and tab from a section route", () => {
    expect(parseSectionPath("/us/compare")).toEqual({ section: "us", tab: "compare" });
    expect(parseSectionPath("/world/list")).toEqual({ section: "world", tab: "list" });
  });

  /** Verifies that the component defaults to the map tab at a section's root. */
  it("defaults to the map tab at a section's root", () => {
    expect(parseSectionPath("/us")).toEqual({ section: "us", tab: "map" });
    expect(parseSectionPath("/world/")).toEqual({ section: "world", tab: "map" });
  });

  /** Verifies that the component returns null outside both sections. */
  it("returns null outside both sections", () => {
    // People, privacy, the root and look-alike paths have no section tabs.
    for (const path of ["/people", "/privacy", "/", "/usa/map", "/worldwide"]) {
      expect(parseSectionPath(path)).toBeNull();
    }
  });
});

/** Groups checks for SECTION_TABS. */
describe("SECTION_TABS", () => {
  /** Verifies that the component is Map, Compare, List in that order. */
  it("is Map, Compare, List in that order", () => {
    expect(SECTION_TABS.map(
      /**
       * Builds the representation for each entry.
       * @param tab - the Map, Compare, or List tab.
       * @returns the converted record or lookup entry.
       */
      (tab) => tab.label)).toEqual(["Map", "Compare", "List"]);
  });

  // That every tab has a matching route in App.tsx is tested by rendering the app (App.test.tsx).
});
