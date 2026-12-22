/** Compares selected People and their US visits side by side. */
import { useEffect, useState } from "react";
import type { Person } from "@familypassportmap/shared";
import { listPeople } from "../api/people";
import { getAllVisits, type PersonVisits } from "../api/visits";
import { UsMap } from "../components/UsMap";
import { StateCounter } from "../components/StateCounter";

/**
 * The Compare page: pick two or more people and see their visited-state maps rendered
 * side by side.
 * @returns the rendered page.
 */
export function ComparePage() {
  const [people, setPeople] = useState<Person[]>([]);
  const [visits, setVisits] = useState<PersonVisits[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(/** Synchronizes the view when its inputs change. */ () => {
    Promise.all([listPeople(), getAllVisits()])
      .then(/** Stores the People and visit responses together for the view. @param props - the supplied inputs. */ ([loadedPeople, loadedVisits]) => {
        setPeople(loadedPeople);
        setVisits(loadedVisits);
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
   * Looks up a person's visited state codes.
   * @param personId - the person's id.
   * @returns their visited state codes, or an empty array if they have none on record.
   */
  function visitsForPerson(personId: string): string[] {
    return visits.find(
      /**
       * Finds the rows belonging to the Person.
       * @param v - the visit row being inspected.
       * @returns whether this is the desired entry.
       */
      (v) => v.personId === personId)?.stateCodes ?? [];
  }

  // Still waiting on the initial fetch.
  if (loading) return <p className="text-[var(--color-text-muted)]">Loading…</p>;

  // Nothing to compare without at least one person.
  if (people.length === 0) {
    return <p className="text-[var(--color-text-muted)]">No one added yet — add a person on the People page first.</p>;
  }

  const selectedPeople = people.filter(
    /**
     * Limits the state comparison to People selected by the guest or User.
     * @param p - a visible Person.
     * @returns true when the Person's checkbox is selected.
     */
    (p) => selectedIds.has(p.id));

  return (
    <div>
      <h1 className="text-2xl md:text-3xl font-bold mb-4">US Compare</h1>

      {error && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300 text-sm">
          {error}
        </div>
      )}

      <fieldset className="mb-6 p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)]">
        <legend className="text-sm font-medium px-2">Select people to compare</legend>
        <div className="flex flex-wrap gap-4 mt-2">
          {people.map(
            /**
             * Lets the User include or exclude a Person's US map.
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

      {selectedPeople.length === 0 && (
        <p className="text-[var(--color-text-muted)]">Select people above to compare their maps.</p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* One map per selected person, each rendered in that person's own color. */}
        {selectedPeople.map(
          /**
           * Uses the same scale for every selected Person's state map.
           * @param person - a Person selected for comparison.
           * @returns the Person's heading and read-only US map.
           */
          (person) => (
          <div key={person.id}>
            <h2 className="text-lg font-semibold mb-2 flex items-center gap-2">
              <span
                className="w-3 h-3 rounded-full inline-block shrink-0"
                style={{ backgroundColor: person.colorHex }}
              />
              {person.name}
              <StateCounter count={visitsForPerson(person.id).length} />
            </h2>
            <UsMap visitedStateCodes={visitsForPerson(person.id)} color={person.colorHex} />
          </div>
        ))}
      </div>
    </div>
  );
}
