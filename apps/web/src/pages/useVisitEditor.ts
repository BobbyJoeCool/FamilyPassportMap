/** Shares visit loading and mutation state between the US and World maps. */
import { useEffect, useMemo, useRef, useState } from "react";

type ReadVisits = (personId: string) => Promise<string[]>;
type WriteVisit = (personId: string, code: string) => Promise<void>;
type VisitRequest = { personId: string | null; attempt: number };
type VisitSnapshot = { request: VisitRequest; codes: string[] | null; error: string | null };

/**
 * Loads a snapshot for the current selection and lets one visit change at a time use it.
 * @param personId - the selected Person, or null while the People list is loading.
 * @param read - the state or country visit reader.
 * @param mark - the writer for a newly visited place.
 * @param unmark - the writer for clearing a visit.
 * @returns the current snapshot, edit status, errors, and actions.
 */
export function useVisitEditor(
  personId: string | null,
  read: ReadVisits,
  mark: WriteVisit,
  unmark: WriteVisit,
) {
  const [attempt, setAttempt] = useState(0);
  // A fresh identity also distinguishes selecting A again after moving through B.
  const request = useMemo(
    /**
     * Creates an identity for this Person’s current visit read and retry attempt.
     * @returns the request identity associated with the next response.
     */
    () => ({ personId, attempt }), [personId, attempt]);
  const [snapshot, setSnapshot] = useState<VisitSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [writeError, setWriteError] = useState<{ personId: string; message: string } | null>(null);
  const writing = useRef(false);

  useEffect(
    /**
     * Reads the current Person’s visits and suppresses stale results during cleanup.
     * @returns cleanup that ignores results after this effect is superseded.
     */
    () => {
    if (!request.personId) return;
    let current = true;
    void read(request.personId).then(
      /**
       * Publishes visits only while the request belongs to the current Person.
       * @param codes - the current set of visit codes.
       */
      (codes) => {
        if (current) setSnapshot({ request, codes, error: null });
      },
      /**
       * Reports a failed read only while it belongs to the active request.
       * @param error - the failure reported by the preceding operation.
       */
      (error: unknown) => {
        if (current)
          setSnapshot({
            request,
            codes: null,
            error: error instanceof Error ? error.message : "Couldn't load visits.",
          });
      },
    );
    return /** Invalidates pending results when the effect is cleaned up. */ () => {
      current = false;
    };
  }, [read, request]);

  const active = snapshot?.request === request ? snapshot : null;
  const codes = active?.codes ?? null;

  /** Discards the current read result and requests the selected Person's visits again. */
  function reload(): void {
    setAttempt(
      /**
       * Advances the read attempt so the current visits are reloaded.
       * @param previous - the previously stored value.
       * @returns the next visit read attempt number.
       */
      (previous) => previous + 1);
  }

  /**
   * Optimistically changes one visit. A failed response requires a fresh read because the
   * server may have saved the change before the connection failed.
   * @param code - the USPS or ISO code to change.
   */
  async function toggle(code: string): Promise<void> {
    if (!personId || codes === null || writing.current) return;

    // The ref also guards two events dispatched before React can render the busy state.
    writing.current = true;
    setBusy(true);
    setWriteError(null);
    const visited = codes.includes(code);
    setSnapshot({
      request,
      codes: visited ? codes.filter(
        /**
         * Updates the local visit list during an unmark request.
         * @param value - a stored visit code.
         * @returns true for each visit other than the one being removed.
         */
        (value) => value !== code) : [...codes, code],
      error: null,
    });

    try {
      await (visited ? unmark(personId, code) : mark(personId, code));
    } catch (error) {
      setWriteError({
        personId,
        message: error instanceof Error ? error.message : "Couldn't save that visit.",
      });
      reload();
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  return {
    codes,
    busy,
    readError: active?.error,
    writeError: writeError?.personId === personId ? writeError.message : null,
    reload,
    toggle,
  };
}
