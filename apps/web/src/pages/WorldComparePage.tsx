/** Compares People’s country visits using one shared continent view. */
import { useEffect, useState } from "react";
import type { Person } from "@familypassportmap/shared";
import { COUNTRIES } from "@familypassportmap/shared";
import { listPeople } from "../api/people";
import { getAllCountries, type PersonCountries } from "../api/countries";
import { WorldMap, type WorldView } from "../components/WorldMap";
import { ContinentSelector } from "../components/ContinentSelector";
import { StateCounter } from "../components/StateCounter";

/**
 * The World Compare page: pick two or more people and see their visited-country maps side by
 * side, all framed on the same continent (or the whole world) via one shared selector.
 * @returns the rendered page.
 */
export function WorldComparePage() {
  const [people, setPeople] = useState<Person[]>([]);
  const [countries, setCountries] = useState<PersonCountries[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [view, setView] = useState<WorldView>("World");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(/** Synchronizes the view when its inputs change. */ () => {
    Promise.all([listPeople(), getAllCountries()])
      .then(/** Stores the People and visit responses together for the view. @param props - the supplied inputs. */ ([loadedPeople, loadedCountries]) => {
        setPeople(loadedPeople);
        setCountries(loadedCountries);
      })
      .catch(
        /**
         * Displays the operation failure in the current view.
         * @param err - the failure reported by the preceding operation.
         */
        (err) => setError(err instanceof Error ? err.message : "Failed to load data"))
      .finally(/** Clears the loading state after the request settles. */ () => setLoading(false));
  }, []);

  /**
   * Adds or removes a person from the set of people currently being compared.
   * @param id - the id of the person whose checkbox was toggled.
   */
  function togglePerson(id: string) {
    setSelectedIds(
      /**
       * Toggles membership in the current comparison selection.
       * @param prev - the current set of People selected for comparison.
       * @returns the updated comparison selection.
       */
      (prev) => {
      // Copy rather than mutate the previous Set, so React sees a new reference and re-renders.
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  /**
   * Looks up a person's visited country codes.
   * @param personId - the person's id.
   * @returns their visited country codes, or an empty array if they have none on record.
   */
  function countriesForPerson(personId: string): string[] {
    return countries.find(
      /**
       * Finds the rows belonging to the Person.
       * @param c - the country or recorded call currently being inspected.
       * @returns whether this is the desired entry.
       */
      (c) => c.personId === personId)?.countryCodes ?? [];
  }

  // Still waiting on the initial fetch.
  if (loading) return <p className="text-[var(--color-text-muted)]">Loading…</p>;

  const selectedPeople = people.filter(
    /**
     * Limits the country comparison to People with checked names.
     * @param p - a visible Person.
     * @returns true when the Person's ID is selected.
     */
    (p) => selectedIds.has(p.id));

  return (
    <div>
      <h1 className="text-2xl md:text-3xl font-bold mb-4">World Compare</h1>

      {error && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300 text-sm">
          {error}
        </div>
      )}

      {/* Nothing to compare without at least one person. */}
      {people.length === 0 ? (
        <p className="text-[var(--color-text-muted)]">No one added yet — add a person on the People page first.</p>
      ) : (
        <>
          <fieldset className="mb-6 p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)]">
            <legend className="text-sm font-medium px-2">Select people to compare</legend>
            <div className="flex flex-wrap gap-4 mt-2">
              {people.map(
                /**
                 * Lets the User include or exclude a Person's world map.
                 * @param person - an available Person.
                 * @returns the checkbox with the Person's name and color.
                 */
                (person) => (
                <label key={person.id} className="flex items-center gap-2 cursor-pointer text-sm">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(person.id)}
                    onChange={/** Applies the selected control value. */ () => togglePerson(person.id)}
                    className="rounded"
                  />
                  <span
                    className="w-3 h-3 rounded-full inline-block shrink-0"
                    style={{ backgroundColor: person.colorHex }}
                  />
                  {person.name}
                </label>
              ))}
            </div>
          </fieldset>

          {/* No cards yet: prompt for a selection instead of showing a selector with nothing to zoom. */}
          {selectedPeople.length === 0 ? (
            <p className="text-[var(--color-text-muted)]">Select people above to compare their maps.</p>
          ) : (
            <div className="mb-4">
              <ContinentSelector value={view} onChange={setView} />
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* One read-only map per selected person, all framed on the shared view. */}
            {selectedPeople.map(
              /**
               * Renders the shared World or continent view for each Person being compared.
               * @param person - a Person selected for comparison.
               * @returns the heading and read-only map for that Person.
               */
              (person) => (
              <div key={person.id}>
                <h2 className="text-lg font-semibold mb-2 flex flex-wrap items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-full inline-block shrink-0"
                    style={{ backgroundColor: person.colorHex }}
                  />
                  {person.name}
                  <StateCounter
                    count={countriesForPerson(person.id).length}
                    total={COUNTRIES.length}
                    label="countries"
                  />
                </h2>
                <WorldMap visitedCountryCodes={countriesForPerson(person.id)} color={person.colorHex} view={view} />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
