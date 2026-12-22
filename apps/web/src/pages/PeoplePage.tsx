/** People management, including optional photos and Primary Person actions. */
import { useEffect, useRef, useState } from "react";
import type { PeopleAllowance, Person } from "@familypassportmap/shared";
import { COUNTRIES, PEOPLE_CAP_MESSAGE } from "@familypassportmap/shared";
import {
  claimPerson,
  createPerson,
  deletePerson,
  getPeopleAllowance,
  listPeople,
  updatePerson,
  uploadPersonPhoto,
} from "../api/people";
import { getAllVisits, type PersonVisits } from "../api/visits";
import { getAllCountries, type PersonCountries } from "../api/countries";
import { PersonAvatar } from "../components/PersonAvatar";
import { StateCounter } from "../components/StateCounter";

const DEFAULT_COLOR = "#3366cc";

/**
 * The People page: add, edit, and delete family members, each shown with their avatar,
 * name, and visited-state and visited-country counts.
 * @returns the rendered page.
 */
export function PeoplePage() {
  const [people, setPeople] = useState<Person[]>([]);
  const [visits, setVisits] = useState<PersonVisits[]>([]);
  const [countries, setCountries] = useState<PersonCountries[]>([]);
  const [allowance, setAllowance] = useState<PeopleAllowance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState(DEFAULT_COLOR);
  const [newColorTouched, setNewColorTouched] = useState(false);
  const [newPhoto, setNewPhoto] = useState<File | null>(null);
  const newPhotoInput = useRef<HTMLInputElement>(null);
  const [photoProblem, setPhotoProblem] = useState<{ id: string; name: string; reason: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState(DEFAULT_COLOR);
  const [saving, setSaving] = useState(false);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [claimingId, setClaimingId] = useState<string | null>(null);

  useEffect(/** Refreshes People and allowances when the page opens. */ () => {
    refresh();
  }, []);

  /**
   * Reloads the people list, their visited-state and visited-country counts, and how many
   * more People this User may add, from the server.
   */
  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [loadedPeople, loadedVisits, loadedCountries, loadedAllowance] = await Promise.all([
        listPeople(),
        getAllVisits(),
        getAllCountries(),
        getPeopleAllowance(),
      ]);
      setPeople(loadedPeople);
      setVisits(loadedVisits);
      setCountries(loadedCountries);
      setAllowance(loadedAllowance);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load people");
    } finally {
      setLoading(false);
    }
  }

  /**
   * Looks up how many states a person has visited.
   * @param personId - the person's id.
   * @returns the number of states on record for them, or 0 if they have none.
   */
  function stateCountFor(personId: string): number {
    return visits.find(
      /**
       * Identifies the state visit row for the requested Person.
       * @param v - the visit row being inspected.
       * @returns whether this is the desired entry.
       */
      (v) => v.personId === personId)?.stateCodes.length ?? 0;
  }

  /**
   * Looks up how many countries a person has visited.
   * @param personId - the person's id.
   * @returns the number of countries on record for them, or 0 if they have none.
   */
  function countryCountFor(personId: string): number {
    return countries.find(
      /**
       * Identifies the country visit row for the requested Person.
       * @param c - a Person’s row of visited country codes.
       * @returns whether this is the desired entry.
       */
      (c) => c.personId === personId)?.countryCodes.length ?? 0;
  }

  /**
   * Validates the "Add a person" form before submit.
   * @returns true if the form is valid; otherwise populates `formErrors` and returns false.
   */
  function validateAddForm(): boolean {
    const errors: Record<string, string> = {};
    // Name is required.
    if (!newName.trim()) errors.name = "Name is required.";
    // A color must have been explicitly picked, not just left at the default.
    if (!newColorTouched) errors.color = "Please choose a color.";
    // Photo is optional, but if provided it must fit the size limit.
    if (newPhoto && newPhoto.size > 5 * 1024 * 1024) errors.photo = "Photo must be under 5 MB.";
    // ...and be one of the allowed image types.
    if (newPhoto && !["image/jpeg", "image/png", "image/webp"].includes(newPhoto.type)) {
      errors.photo = "Photo must be JPEG, PNG, or WebP.";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }

  /**
   * Submits the "Add a person" form: creates the person, then uploads their photo if one
   * was chosen. A photo failure leaves the saved Person visible and refers to their Edit action.
   * @param event - the form submit event.
   */
  async function handleAdd(event: React.FormEvent) {
    event.preventDefault();
    if (!validateAddForm()) return;

    setSubmitting(true);
    setError(null);
    setPhotoProblem(null);
    try {
      const person = await createPerson({ name: newName.trim(), colorHex: newColor });
      setNewName("");
      setNewColor(DEFAULT_COLOR);
      setNewColorTouched(false);
      setNewPhoto(null);
      if (newPhotoInput.current) newPhotoInput.current.value = "";
      setFormErrors({});
      // The Person is committed regardless of the optional image's outcome.
      if (newPhoto) {
        try {
          await uploadPersonPhoto(person.id, newPhoto);
        } catch (err) {
          setPhotoProblem({ id: person.id, name: person.name, reason: err instanceof Error ? err.message : "Failed to upload photo" });
        }
      }
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add person");
    } finally {
      setSubmitting(false);
    }
  }

  /**
   * Switches a person's row into edit mode, seeding the edit form with their current values.
   * @param person - the person to edit.
   */
  function startEdit(person: Person) {
    setEditingId(person.id);
    setEditName(person.name);
    setEditColor(person.colorHex);
  }

  /**
   * Saves an in-progress edit for a person.
   * @param id - the id of the person being edited.
   */
  async function handleSaveEdit(id: string) {
    if (!editName.trim()) {
      setError("Name cannot be empty.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updatePerson(id, { name: editName.trim(), colorHex: editColor });
      setEditingId(null);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update person");
    } finally {
      setSaving(false);
    }
  }

  /**
   * Uploads a replacement photo for a person while editing.
   * @param id - the id of the person whose photo is being replaced.
   * @param file - the newly chosen photo file.
   */
  async function handleEditPhoto(id: string, file: File) {
    setError(null);
    try {
      await uploadPersonPhoto(id, file);
      setPhotoProblem(
        /**
         * Clears the photo warning only for the affected Person.
         * @param previous - the current optional photo warning.
         * @returns the retained warning, or null after the affected Person is updated.
         */
        (previous) => previous?.id === id ? null : previous);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload photo");
    }
  }

  /**
   * Deletes a person after their inline delete confirmation is accepted.
   * @param id - the id of the person to delete.
   */
  async function handleDelete(id: string) {
    setError(null);
    try {
      await deletePerson(id);
      setPhotoProblem(
        /**
         * Clears the photo warning only for the affected Person.
         * @param previous - the current optional photo warning.
         * @returns the retained warning, or null after the affected Person is updated.
         */
        (previous) => previous?.id === id ? null : previous);
      setDeletingId(null);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete person");
    }
  }

  // The server counts owned People (not the visible list, which Link will widen). Until it
  // answers, the form stays enabled; the server enforces the cap regardless.
  const atPeopleCap = allowance !== null && allowance.owned >= allowance.max;

  /**
   * "Set as me" after its confirmation: makes this Person the User's Primary Person.
   * @param id - the Person to Claim.
   */
  async function handleClaim(id: string) {
    setError(null);
    try {
      await claimPerson(id);
      setClaimingId(null);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to set as you");
    }
  }

  const currentPrimary = people.find(
    /**
     * Finds the Primary Person.
     * @param person - the Person being displayed or modified.
     * @returns whether this is the desired entry.
     */
    (person) => person.isPrimary);

  return (
    <div>
      <h1 className="text-2xl md:text-3xl font-bold mb-6">People</h1>

      {error && (
        <div role="alert" className="mb-4 px-4 py-3 rounded-lg bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300 text-sm">
          {error}
        </div>
      )}
      {photoProblem && (
        <p role="status" className="mb-4 text-sm text-[var(--color-text-muted)]">
          {photoProblem.name} was added. Open Edit on their row to retry the photo.
          <span className="block">{photoProblem.reason}</span>
        </p>
      )}

      <form onSubmit={handleAdd} className="mb-8 p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)]">
        <h2 className="text-lg font-semibold mb-3">Add a person</h2>
        {/* At the cap, explain why the form below is disabled. */}
        {atPeopleCap && <p className="mb-3 text-sm text-[var(--color-text-muted)]">{PEOPLE_CAP_MESSAGE}</p>}
        {/* A disabled fieldset turns off every input and the button at once. */}
        <fieldset disabled={atPeopleCap || submitting} className="flex flex-col sm:flex-row gap-3 items-start sm:items-end disabled:opacity-50">
          <label className="flex flex-col gap-1 text-sm font-medium flex-1 min-w-0">
            Name
            <input
              value={newName}
              onChange={
                /**
                 * Updates the new name from the form control.
                 * @param e - the current event.
                 */
                (e) => { setNewName(e.target.value); setFormErrors(
                /**
                 * Clears the affected field error while retaining other validation feedback.
                 * @param p - the current validation errors by field.
                 * @returns the remaining validation errors.
                 */
                (p) => ({ ...p, name: "" })); }}
              className={`px-3 py-2 rounded-md border bg-[var(--color-bg)] text-[var(--color-text)] text-base ${formErrors.name ? "border-[var(--color-danger)]" : "border-[var(--color-border)]"}`}
              placeholder="e.g. Alice"
            />
            {formErrors.name && <span className="text-xs text-[var(--color-danger)]">{formErrors.name}</span>}
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Color
            <input
              type="color"
              value={newColor}
              onChange={/** Updates the new color from the form control. @param e - the current event. */ (e) => {
                setNewColor(e.target.value);
                setNewColorTouched(true);
                setFormErrors(
                  /**
                   * Clears the affected field error while retaining other validation feedback.
                   * @param p - the current validation errors by field.
                   * @returns the remaining validation errors.
                   */
                  (p) => ({ ...p, color: "" }));
              }}
              className={`w-10 h-10 rounded cursor-pointer border ${formErrors.color ? "border-[var(--color-danger)]" : "border-[var(--color-border)]"}`}
            />
            {formErrors.color && <span className="text-xs text-[var(--color-danger)]">{formErrors.color}</span>}
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Photo
            <input
              type="file"
              ref={newPhotoInput}
              accept="image/jpeg,image/png,image/webp"
              onChange={
                /**
                 * Updates the new photo from the form control.
                 * @param e - the current event.
                 */
                (e) => { setNewPhoto(e.target.files?.[0] ?? null); setFormErrors(
                /**
                 * Clears the affected field error while retaining other validation feedback.
                 * @param p - the current validation errors by field.
                 * @returns the remaining validation errors.
                 */
                (p) => ({ ...p, photo: "" })); }}
              className="text-sm text-[var(--color-text-muted)]"
            />
            {formErrors.photo && <span className="text-xs text-[var(--color-danger)]">{formErrors.photo}</span>}
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-lg bg-[var(--color-primary)] text-white font-medium text-sm hover:bg-[var(--color-primary-hover)] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            {submitting ? "Adding…" : "Add person"}
          </button>
        </fieldset>
      </form>

      <h2 className="text-lg font-semibold mb-3">Family</h2>
      {loading ? (
        <p className="text-[var(--color-text-muted)]">Loading…</p>
      ) : people.length === 0 ? (
        <p className="text-[var(--color-text-muted)]">No one added yet. Use the form above to add your first family member.</p>
      ) : (
        <ul className="space-y-2">
          {people.map(
            /**
             * Keeps editing and confirmation controls attached to the affected Person.
             * @param person - the Person identified by the row.
             * @returns the Person row in its current view, edit, or confirmation state.
             */
            (person) => (
            <li
              key={person.id}
              className="flex items-center gap-3 p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)]"
            >
              <PersonAvatar person={person} />
              {/* Each row renders one of four mutually exclusive states: editing this person,
                  confirming their deletion, confirming "Set as me", or the normal view. */}
              {editingId === person.id ? (
                <div className="flex flex-col sm:flex-row gap-2 flex-1 min-w-0 items-start sm:items-center">
                  <input
                    value={editName}
                    onChange={/** Copies the edited Person’s name from the form control. @param e - the current event. */ (e) => setEditName(e.target.value)}
                    className="px-2 py-1 rounded border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)] text-sm flex-1 min-w-0"
                  />
                  <input
                    type="color"
                    value={editColor}
                    onChange={/** Copies the edited Person’s chosen color from the form control. @param e - the current event. */ (e) => setEditColor(e.target.value)}
                    className="w-8 h-8 rounded cursor-pointer border border-[var(--color-border)]"
                  />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={/** Uploads the selected replacement photo for this Person. @param e - the current event. */ (e) => {
                      const file = e.target.files?.[0];
                      if (file) handleEditPhoto(person.id, file);
                    }}
                    className="text-xs text-[var(--color-text-muted)]"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={/** Runs the save edit action when activated. */ () => handleSaveEdit(person.id)}
                      disabled={saving}
                      className="px-3 py-1 rounded bg-[var(--color-primary)] text-white text-sm hover:bg-[var(--color-primary-hover)] disabled:opacity-50 transition-colors"
                    >
                      {saving ? "Saving…" : "Save"}
                    </button>
                    <button
                      onClick={/** Closes the pending edit or confirmation for this row. */ () => setEditingId(null)}
                      className="px-3 py-1 rounded border border-[var(--color-border)] text-sm hover:bg-[var(--color-bg-card)] transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : deletingId === person.id ? (
                <div className="flex flex-col sm:flex-row gap-2 flex-1 min-w-0 items-start sm:items-center">
                  <span className="text-sm">Delete <strong>{person.name}</strong>? Their visited states and countries will also be removed.</span>
                  <div className="flex gap-2">
                    <button
                      onClick={/** Runs the delete action when activated. */ () => handleDelete(person.id)}
                      className="px-3 py-1 rounded bg-[var(--color-danger)] text-white text-sm hover:bg-[var(--color-danger-hover)] transition-colors"
                    >
                      Confirm delete
                    </button>
                    <button
                      onClick={/** Closes the pending edit or confirmation for this row. */ () => setDeletingId(null)}
                      className="px-3 py-1 rounded border border-[var(--color-border)] text-sm hover:bg-[var(--color-bg-card)] transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : claimingId === person.id ? (
                <div className="flex flex-col sm:flex-row gap-2 flex-1 min-w-0 items-start sm:items-center">
                  <span className="text-sm">
                    Set <strong>{person.name}</strong> as you?
                    {/* Before the welcome step there's no current "You" to merge. */}
                    {currentPrimary &&
                      ` "${currentPrimary.name}" (currently you) will be merged in: its visited states and countries are added to ${person.name}, then it's removed.`}
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={/** Runs the claim action when activated. */ () => handleClaim(person.id)}
                      className="px-3 py-1 rounded bg-[var(--color-primary)] text-white text-sm hover:bg-[var(--color-primary-hover)] transition-colors"
                    >
                      Set as me
                    </button>
                    <button
                      onClick={/** Closes the pending edit or confirmation for this row. */ () => setClaimingId(null)}
                      className="px-3 py-1 rounded border border-[var(--color-border)] text-sm hover:bg-[var(--color-bg-card)] transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <span className="font-medium flex-1 min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="truncate max-w-full">{person.name}</span>
                    {/* The signed-in User's own Person. */}
                    {person.isPrimary && (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--color-primary)] text-white text-xs font-medium">
                        You
                      </span>
                    )}
                    <span className="flex flex-wrap gap-1">
                      <StateCounter count={stateCountFor(person.id)} />
                      <StateCounter count={countryCountFor(person.id)} total={COUNTRIES.length} label="countries" />
                    </span>
                  </span>
                  {/* Up to three buttons: let them wrap rather than squeeze on phones. */}
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      onClick={/** Runs the start edit action when activated. */ () => startEdit(person)}
                      className="px-3 py-1 rounded border border-[var(--color-border)] text-sm hover:bg-[var(--color-bg-card)] transition-colors"
                    >
                      Edit
                    </button>
                    {/* Only for People who aren't you: "Set as me" would do nothing, and your
                        Primary Person can't be deleted on its own (only with the account). */}
                    {!person.isPrimary && (
                      <>
                        <button
                          onClick={/** Updates claiming id when the control is activated. */ () => setClaimingId(person.id)}
                          className="px-3 py-1 rounded border border-[var(--color-border)] text-sm hover:bg-[var(--color-bg-card)] transition-colors"
                        >
                          Set as me
                        </button>
                        <button
                          onClick={/** Updates deleting id when the control is activated. */ () => setDeletingId(person.id)}
                          className="px-3 py-1 rounded border border-[var(--color-danger)] text-[var(--color-danger)] text-sm hover:bg-[var(--color-danger)] hover:text-white transition-colors"
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
