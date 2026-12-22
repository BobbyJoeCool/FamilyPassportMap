/** US travel map with per-Person visit editing. */
import { useEffect, useState } from "react";
import { US_STATES, type Person } from "@familypassportmap/shared";
import { listPeople } from "../api/people";
import { getVisitedStates, markVisited, unmarkVisited } from "../api/visits";
import { UsMap } from "../components/UsMap";
import { StateCounter } from "../components/StateCounter";
import { VisitChecklist } from "../components/VisitChecklist";
import { useVisitEditor } from "./useVisitEditor";

/**
 * The Map page: pick a person, then click states on an interactive US map to mark or
 * unmark them as visited.
 * @returns the rendered page.
 */
export function MapPage() {
  const [people, setPeople] = useState<Person[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const visits = useVisitEditor(selectedId, getVisitedStates, markVisited, unmarkVisited);

  useEffect(/** Synchronizes the view when its inputs change. */ () => {
    listPeople()
      .then(/** Loads the People dropdown and selects the first Person. @param loaded - the data returned by the request. */ (loaded) => {
        setPeople(loaded);
        setSelectedId(loaded[0]?.id ?? null);
      })
      .catch(
        /**
         * Displays the operation failure in the current view.
         * @param err - the failure reported by the preceding operation.
         */
        (err) => setError(err instanceof Error ? err.message : "Failed to load people"))
      .finally(/** Clears the loading state after the request settles. */ () => setLoading(false));
  }, []);

  const selectedPerson = people.find(
    /**
     * Finds the current Person selection.
     * @param person - the Person being displayed or modified.
     * @returns whether this is the desired entry.
     */
    (person) => person.id === selectedId) ?? null;

  // Still waiting on the initial people fetch.
  if (loading) {
    return <p className="text-[var(--color-text-muted)]">Loading…</p>;
  }
  if (error) return <p role="alert">{error}</p>;

  // Nothing to show without at least one person.
  if (people.length === 0) {
    return <p className="text-[var(--color-text-muted)]">No one added yet — add a person on the People page first.</p>;
  }

  return (
    <div>
      <h1 className="text-2xl md:text-3xl font-bold mb-4">US Map</h1>

      {visits.writeError && (
        <div role="alert" className="mb-4 px-4 py-3 rounded-lg bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300 text-sm">
          {visits.writeError}
        </div>
      )}

      <div className="mb-4 flex items-center gap-3">
        <label className="text-sm font-medium">
          Person
          <select
            value={selectedId ?? ""}
            disabled={visits.busy}
            onChange={/** Changes the Person selected in the dropdown. @param e - the current event. */ (e) => setSelectedId(e.target.value)}
            className="ml-2 px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)] text-base"
          >
            {people.map(
              /**
               * Adds a Person to the US map's Person picker.
               * @param person - a Person whose state visits can be shown.
               * @returns the option keyed and selected by Person ID.
               */
              (person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </label>
        {visits.codes && <StateCounter count={visits.codes.length} />}
      </div>

      {visits.readError && (
        <p role="alert">
          {visits.readError}{" "}
          <button type="button" className="underline" onClick={visits.reload}>Retry loading visits</button>
        </p>
      )}
      {selectedPerson && visits.codes === null && !visits.readError && <p role="status">Loading visits…</p>}
      {selectedPerson && visits.codes && (
        <div className="w-full max-w-4xl mx-auto">
          <UsMap
            visitedStateCodes={visits.codes}
            color={selectedPerson.colorHex}
            onToggleState={visits.busy ? undefined : visits.toggle}
          />
          <VisitChecklist kind="state" places={US_STATES} visits={visits.codes} busy={visits.busy} onToggle={visits.toggle} />
        </div>
      )}
    </div>
  );
}
