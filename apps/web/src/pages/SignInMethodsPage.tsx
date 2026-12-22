/** Sign-in method management and availability for the current account. */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import {
  DEFAULT_PASSKEY_NAME,
  LAST_METHOD_MESSAGE,
  PROVIDER_LABELS,
  SIGN_IN_ERRORS,
  TAKEN_MESSAGE,
  type AvailableSignInMethods,
  type SignInError,
  type SignInMethodKind,
  type SignInMethodSummary,
} from "@familypassportmap/shared";
import {
  createPasskey,
  fetchAvailableSignInMethods,
  listSignInMethods,
  providerSignInUrl,
  removeSignInMethod,
  renamePasskey,
} from "../api/auth";
import { PasskeyIcon, ProviderButton } from "../components/SignInButtons";
import { canUsePasskeys, passkeyErrorMessage } from "../passkeySupport";

/** Where adding a method came back with an error (the `error` query value). */
const ADD_ERRORS: Record<SignInError, string> = {
  cancelled: "Adding that sign-in was cancelled.",
  failed: "Adding that sign-in didn't work. Please try again.",
  taken: TAKEN_MESSAGE,
};

/** How each kind of method is named in the list. */
const KIND_LABELS: Record<SignInMethodKind, string> = { ...PROVIDER_LABELS, passkey: "Passkey" };

/**
 * A date for the list, e.g. "Nov 20, 2026".
 * @param iso - an ISO timestamp.
 * @returns the formatted date.
 */
function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

/**
 * The Sign-in methods page (`/account/sign-in`, from the account menu): every way the User can sign
 * in, with remove (never the last one) and rename for passkeys, plus adding a provider account or a
 * passkey.
 * @returns the rendered page.
 */
export function SignInMethodsPage() {
  const [params, setParams] = useSearchParams();
  const [methods, setMethods] = useState<SignInMethodSummary[] | null>(null);
  const [available, setAvailable] = useState<AvailableSignInMethods | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [passkeyName, setPasskeyName] = useState("");
  const [busy, setBusy] = useState(false);

  // A provider round trip that failed comes back with ?error=.
  const returnedError = params.get("error");
  const addError = returnedError === null ? null : ADD_ERRORS[SIGN_IN_ERRORS.find(
    /**
     * Finds the entries matching this condition.
     * @param known - the supported value being checked.
     * @returns whether this is the desired entry.
     */
    (known) => known === returnedError) ?? "failed"];

  /** Reloads the list from the server after a change. */
  const refresh = useCallback(/** Refreshes the sign-in methods and displays any load error. */ async () => {
    try {
      setMethods(await listSignInMethods());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load your sign-in methods.");
    }
  }, []);

  useEffect(/** Synchronizes the view when its inputs change. */ () => {
    // First load: state is set only when each answer arrives.
    listSignInMethods()
      .then(setMethods)
      .catch(
        /**
         * Displays the operation failure in the current view.
         * @param err - the failure reported by the preceding operation.
         */
        (err: unknown) => setError(err instanceof Error ? err.message : "Couldn't load your sign-in methods."));
    fetchAvailableSignInMethods()
      .then(setAvailable)
      .catch(/** Shows the unavailable sign-in state when the options request fails. */ () => setAvailable({ providers: [], passkeys: false }));
  }, []);

  /**
   * Runs one change, then reloads the list; shows the server's message if it fails.
   * @param action - the change.
   */
  async function change(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    // A new action replaces any message left over from a provider round trip.
    if (returnedError) setParams({}, { replace: true });
    try {
      await action();
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  /**
   * Saves a passkey's new name.
   * @param event - the rename form's submit.
   * @param id - the passkey.
   */
  function handleRename(event: FormEvent, id: string) {
    event.preventDefault();
    void change(/** Performs the selected sign-in method action through the shared error-handling flow. */ async () => {
      await renamePasskey(id, renameValue);
      setRenamingId(null);
    });
  }

  /**
   * Creates a passkey on this device and adds it to the account.
   * @param event - the add form's submit.
   */
  function handleAddPasskey(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    createPasskey(passkeyName.trim() || DEFAULT_PASSKEY_NAME)
      .then(/** Processes the successful response from the preceding operation. */ async () => {
        setPasskeyName("");
        await refresh();
      })
      .catch(
        /**
         * Displays the operation failure in the current view.
         * @param err - the failure reported by the preceding operation.
         */
        (err: unknown) => setError(passkeyErrorMessage(err)))
      .finally(/** Re-enables the controls after the action settles. */ () => setBusy(false));
  }

  // Provider rows remain visible for reference when the server no longer enables them.
  const usable = methods?.filter(
    /**
     * Finds the methods that can keep the User from losing access.
     * @param props - the stored sign-in method's kind.
     * @returns true for a registered passkey or a configured provider.
     */
    ({ kind }) => kind === "passkey" || available?.providers.includes(kind));
  const lastUsableId = usable?.length === 1 ? usable[0].id : null;
  const canRemoveAny = (usable?.length ?? 0) > 0;
  const smallButton = "px-3 py-1 rounded border border-[var(--color-border)] text-sm hover:bg-[var(--color-bg-card)] disabled:opacity-50 transition-colors";

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl md:text-3xl font-bold mb-2">Sign-in methods</h1>
      <p className="text-[var(--color-text-muted)] mb-6">
        Every way you can sign in to this account. Keep at least two, so losing one doesn't lock you out.
      </p>

      {/* A failed provider round trip, or a failed change on this page. */}
      {(error ?? addError) && (
        <p role="alert" className="mb-4 px-4 py-3 rounded-lg bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300 text-sm">
          {error ?? addError}
        </p>
      )}

      {!methods && !error && <p className="text-[var(--color-text-muted)]">Loading…</p>}
      {methods && (
        <ul className="space-y-2 mb-8">
          {/* One row per method: what it is, when it was added and last used, and its actions. */}
          {methods.map(
            /**
             * Switches between displaying a method and renaming its passkey.
             * @param method - a saved sign-in method.
             * @returns the method row with the actions currently available to it.
             */
            (method) => (
            <li key={method.id} className="flex flex-wrap items-center gap-3 p-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)]">
              {renamingId === method.id ? (
                <form onSubmit={
                  /**
                   * Passes this form submission to its save handler.
                   * @param event - the browser event that triggered the action.
                   */
                  (event) => handleRename(event, method.id)} className="flex flex-1 flex-wrap gap-2">
                  <label className="sr-only" htmlFor={`rename-${method.id}`}>
                    Passkey name
                  </label>
                  <input
                    id={`rename-${method.id}`}
                    value={renameValue}
                    maxLength={40}
                    onChange={
                      /**
                       * Updates the rename value from the form control.
                       * @param event - the browser event that triggered the action.
                       */
                      (event) => setRenameValue(event.target.value)}
                    className="flex-1 min-w-0 px-3 py-1 rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] text-base"
                  />
                  <button type="submit" disabled={busy} className={smallButton}>
                    Save
                  </button>
                  <button type="button" onClick={/** Closes the pending edit or confirmation for this row. */ () => setRenamingId(null)} className={smallButton}>
                    Cancel
                  </button>
                </form>
              ) : (
                <>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">
                      <span className="text-[var(--color-text-muted)]">{KIND_LABELS[method.kind]}:</span> {method.label}
                    </p>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      Added {shortDate(method.createdAt)} · Last used {shortDate(method.lastUsedAt)}
                    </p>
                    {available && method.kind !== "passkey" && !available.providers.includes(method.kind) && (
                      <p className="text-xs text-[var(--color-text-muted)]">Unavailable for sign-in</p>
                    )}
                  </div>
                  {/* Only passkeys have a name of their own to change. */}
                  {method.kind === "passkey" && (
                    <button
                      type="button"
                      onClick={/** Updates renaming id when the control is activated. */ () => {
                        setRenamingId(method.id);
                        setRenameValue(method.label);
                      }}
                      className={smallButton}
                    >
                      Rename
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy || !canRemoveAny || method.id === lastUsableId}
                    onClick={/** Runs the change action when activated. */ () => change(
                      /**
                       * Performs the selected sign-in method action through the shared error-handling flow.
                       * @returns a promise that settles after the selected method is removed.
                       */
                      () => removeSignInMethod(method.id))}
                    className={smallButton}
                  >
                    Remove
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {lastUsableId && <p className="-mt-6 mb-8 text-sm text-[var(--color-text-muted)]">{LAST_METHOD_MESSAGE}</p>}
      {available && methods?.length && !canRemoveAny ? (
        <p className="-mt-6 mb-8 text-sm text-[var(--color-text-muted)]">Add a working sign-in method before removing an existing one.</p>
      ) : null}

      <h2 className="text-lg font-semibold mb-3">Add a sign-in method</h2>
      {available && (
        <div className="space-y-6">
          {/* A provider: round trip through it, coming back here. */}
          {available.providers.length > 0 && (
            <div className="grid gap-2 sm:grid-cols-3">
              {available.providers.map(
                /**
                 * Starts the provider flow that links a method to the signed-in account.
                 * @param provider - an enabled OAuth provider.
                 * @returns the add-method link that returns to account settings.
                 */
                (provider) => (
                <ProviderButton key={provider} provider={provider} href={providerSignInUrl(provider, "/account/sign-in", "add")}>
                  Add {PROVIDER_LABELS[provider]}
                </ProviderButton>
              ))}
            </div>
          )}

          {/* A passkey made on this device. */}
          {available.passkeys && canUsePasskeys() && (
            <form onSubmit={handleAddPasskey} className="flex flex-wrap items-end gap-2">
              <label className="text-sm font-medium flex-1 min-w-48">
                Passkey name
                <input
                  value={passkeyName}
                  maxLength={40}
                  placeholder="e.g. Bob's iPhone"
                  onChange={
                    /**
                     * Updates the passkey name from the form control.
                     * @param event - the browser event that triggered the action.
                     */
                    (event) => setPasskeyName(event.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] text-base"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="flex h-10 items-center gap-2 px-3 rounded border border-[var(--color-primary)] bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-sm font-medium disabled:opacity-50 transition-colors"
              >
                <PasskeyIcon />
                Add passkey
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
