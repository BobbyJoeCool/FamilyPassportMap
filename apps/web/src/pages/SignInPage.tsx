/** Offers provider sign-in and passkey actions and reports sign-in failures. */
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  DEFAULT_LANDING_PATH,
  PROVIDER_LABELS,
  SIGN_IN_ERRORS,
  TAKEN_MESSAGE,
  type AvailableSignInMethods,
  type SignInError,
} from "@familypassportmap/shared";
import { createPasskey, fetchAvailableSignInMethods, providerSignInUrl, signInWithPasskey } from "../api/auth";
import { PasskeyButton, ProviderButton } from "../components/SignInButtons";
import { loadPage } from "../navigation";
import { canUsePasskeys, passkeyErrorMessage } from "../passkeySupport";

/** What to tell the visitor for each way sign-in can fail (the `error` query value). */
const ERROR_MESSAGES: Record<SignInError, string> = {
  cancelled: "Sign-in was cancelled.",
  failed: "Sign-in didn't work. Please try again.",
  taken: TAKEN_MESSAGE,
};

/**
 * The public sign-in page: every signed-out visit lands here. Offers whichever sign-in methods the
 * server has set up (`GET /api/auth/methods`): a button per provider, and a passkey.
 * Any of them signs in, or creates an account the first time, then returns to `returnTo`.
 * @returns the rendered page.
 */
export function SignInPage() {
  const [params] = useSearchParams();
  const returnTo = params.get("returnTo") ?? DEFAULT_LANDING_PATH;
  const error = params.get("error");
  // No error → no message. An error code we don't recognize still gets the generic message.
  const errorMessage =
    error === null ? null : ERROR_MESSAGES[SIGN_IN_ERRORS.find(
      /**
       * Finds the entries matching this condition.
       * @param known - the supported value being checked.
       * @returns whether this is the desired entry.
       */
      (known) => known === error) ?? "failed"];

  const [methods, setMethods] = useState<AvailableSignInMethods | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyError, setPasskeyError] = useState<string | null>(null);

  useEffect(/** Synchronizes the view when its inputs change. @returns cleanup that ignores results after this effect is superseded. */ () => {
    let cancelled = false;
    fetchAvailableSignInMethods()
      .then(/** Publishes the returned sign-in method options. @param available - the sign-in methods advertised by the server. */ (available) => {
        // Ignore a response that lands after unmount (StrictMode double-mount in dev).
        if (!cancelled) setMethods(available);
      })
      .catch(/** Shows that sign-in options could not be loaded. */ () => {
        if (!cancelled) setLoadError(true);
      });
    return /** Invalidates pending results when the effect is cleaned up. */ () => {
      cancelled = true;
    };
  }, []);

  /**
   * Runs a passkey ceremony, then loads the page it leads to (a full load, so the app starts over
   * signed in).
   * @param ceremony - sign in with an existing passkey, or create an account with a new one.
   */
  async function handlePasskey(ceremony: () => Promise<{ redirectTo: string } | undefined>) {
    setPasskeyBusy(true);
    setPasskeyError(null);
    try {
      const result = await ceremony();
      loadPage(result?.redirectTo ?? returnTo);
    } catch (err) {
      setPasskeyError(passkeyErrorMessage(err));
      setPasskeyBusy(false);
    }
  }

  const showPasskeys = !!methods?.passkeys && canUsePasskeys();

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-sm p-6 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] text-center">
        <h1 className="text-2xl font-bold text-[var(--color-text-heading)] mb-2">🗺️ FamilyPassportMap</h1>
        <p className="text-[var(--color-text-muted)] mb-6">Track where you and your family have been.</p>

        {/* Only shown after a failed or cancelled attempt. */}
        {errorMessage && (
          <p role="alert" className="mb-4 text-sm text-[var(--color-danger)]">
            {errorMessage}
          </p>
        )}

        {/* Until the server says which methods exist, show nothing that might not work. */}
        {loadError && <p className="text-sm text-[var(--color-danger)]">Couldn't load the sign-in options. Refresh to try again.</p>}
        {!methods && !loadError && <p className="text-sm text-[var(--color-text-muted)]">Loading…</p>}

        {methods && (
          <div className="space-y-3">
            {/* One button per provider set up on the server. Plain links: the browser must leave and come back. */}
            {methods.providers.map(
              /**
               * Starts sign-in with a configured provider.
               * @param provider - an enabled OAuth provider.
               * @returns the sign-in link carrying the requested return path.
               */
              (provider) => (
              <ProviderButton key={provider} provider={provider} href={providerSignInUrl(provider, returnTo)}>
                Continue with {PROVIDER_LABELS[provider]}
              </ProviderButton>
            ))}

            {/* Passkeys need browser support and a secure page (https or localhost). */}
            {showPasskeys && (
              <div className="space-y-1">
                <PasskeyButton disabled={passkeyBusy} onClick={/** Runs the passkey action when activated. */ () => handlePasskey(
                  /**
                   * Performs the selected sign-in method action through the shared error-handling flow.
                   * @returns the passkey sign-in result and destination.
                   */
                  () => signInWithPasskey(returnTo))}>
                  Sign in with a passkey
                </PasskeyButton>
                <button
                  type="button"
                  disabled={passkeyBusy}
                  onClick={/** Runs the passkey action when activated. */ () => handlePasskey(
                    /**
                     * Performs the selected sign-in method action through the shared error-handling flow.
                     * @returns the account registration result and welcome destination.
                     */
                    () => createPasskey())}
                  className="text-sm underline text-[var(--color-text-muted)]"
                >
                  New here? Create an account with a passkey
                </button>
                {passkeyError && (
                  <p role="alert" className="text-sm text-[var(--color-danger)]">
                    {passkeyError}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <Link to="/privacy" className="inline-block mt-4 text-sm text-[var(--color-text-muted)] underline">
          Privacy
        </Link>
      </div>
    </div>
  );
}
