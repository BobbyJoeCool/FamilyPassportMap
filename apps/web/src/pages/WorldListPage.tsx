/** Groups countries by continent and shows the People who have visited them. */
import { useEffect, useState } from "react";
import type { Person } from "@familypassportmap/shared";
import { CONTINENTS, countriesByContinent } from "@familypassportmap/shared";
import { listPeople } from "../api/people";
import { getAllCountries, type PersonCountries } from "../api/countries";
import { PersonAvatar } from "../components/PersonAvatar";

/**
 * The World List page: all 195 countries, grouped into one section per continent, with each
 * visitor's avatar shown next to the countries they've been to.
 * @returns the rendered page.
 */
export function WorldListPage() {
  const [people, setPeople] = useState<Person[]>([]);
  const [countries, setCountries] = useState<PersonCountries[]>([]);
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
   * Finds every person who has visited a given country.
   * @param countryCode - the ISO alpha-2 code to look up.
   * @returns the people whose visited-country list includes that country.
   */
  function visitorsForCountry(countryCode: string): Person[] {
    // Reduce each person's record down to just the ids of people who've visited this
    // country, then resolve those ids back to Person objects (keeping People-page order).
    const visitorIds = countries.filter(
      /**
       * Finds the visit lists that contain this country.
       * @param c - a Person's visited-country list.
       * @returns true when the Person visited the selected country.
       */
      (c) => c.countryCodes.includes(countryCode)).map(
      /**
       * Builds the representation for each entry.
       * @param c - the country or recorded call currently being inspected.
       * @returns the converted record or lookup entry.
       */
      (c) => c.personId);
    return people.filter(
      /**
       * Resolves visitor IDs to the People shown in the list.
       * @param p - a visible Person.
       * @returns true when the Person's ID is among the visitors.
       */
      (p) => visitorIds.includes(p.id));
  }

  // Still waiting on the initial fetch.
  if (loading) return <p className="text-[var(--color-text-muted)]">Loading…</p>;

  return (
    <div>
      <h1 className="text-2xl md:text-3xl font-bold mb-6">World List</h1>

      {error && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300 text-sm">
          {error}
        </div>
      )}

      {/* No one to show countries for yet. */}
      {people.length === 0 ? (
        <p className="text-[var(--color-text-muted)]">No one added yet — add a person on the People page first.</p>
      ) : (
        <div className="flex flex-col gap-8">
          {/* One section per continent, in CONTINENTS order. */}
          {CONTINENTS.map(
            /**
             * Groups the country visit rows by continent.
             * @param continent - a continent included in the shared country list.
             * @returns the continent heading and its country rows.
             */
            (continent) => {
            const continentCountries = countriesByContinent(continent);
            return (
              <section key={continent}>
                <h2 className="text-lg font-semibold mb-3">
                  {continent}
                  <span className="ml-2 text-sm font-normal text-[var(--color-text-muted)]">
                    · {continentCountries.length} countries
                  </span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {/* One row per country in this continent (already alphabetical), with its visitors. */}
                  {continentCountries.map(
                    /**
                     * Shows a country with the People who visited it.
                     * @param country - a tracked country in this section.
                     * @returns the country row with its visitor avatars.
                     */
                    (country) => {
                    const visitors = visitorsForCountry(country.code);
                    return (
                      <div
                        key={country.code}
                        className="flex items-center justify-between gap-2 px-4 py-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)]"
                      >
                        <span className="font-medium text-sm">{country.name}</span>
                        <div className="flex gap-1 shrink-0">
                          {visitors.map(
                            /**
                             * Identifies a visitor without taking extra room in the country row.
                             * @param person - a Person who visited the country.
                             * @returns the visitor's compact avatar.
                             */
                            (person) => (
                            <PersonAvatar key={person.id} person={person} size={24} />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
