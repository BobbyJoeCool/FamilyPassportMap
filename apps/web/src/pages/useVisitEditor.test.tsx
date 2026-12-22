/** Regression tests for per-Person visit snapshots and write ordering. */
import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useVisitEditor } from "./useVisitEditor";

/** Verifies that the page ignores a delayed read for the previous Person and edits only the visible visits. */
it("ignores a delayed read for the previous Person and edits only the visible visits", async () => {
  let finishAlice!: (codes: string[]) => void;
  const aliceVisits = new Promise<string[]>(
    /**
     * Captures or completes the asynchronous operation’s result.
     * @param resolve - completes the pending promise.
     */
    (resolve) => {
    finishAlice = resolve;
  });
  const mark = vi.fn(/** Records calls from the code being exercised. */ async () => {});
  const unmark = vi.fn(/** Records calls from the code being exercised. */ async () => {});
  const read = vi.fn(
    /**
     * Controls when the test’s asynchronous operation resolves.
     * @param id - the record identifier.
     * @returns the configured fixture value.
     */
    (id: string) => (id === "alice" ? aliceVisits : Promise.resolve(["NY"])));
  const { result, rerender } = renderHook(
    /**
     * Renders the visit editor with the fixture inputs.
     * @param props - the supplied inputs (id).
     * @returns the test render of the visit editor.
     */
    ({ id }) => useVisitEditor(id, read, mark, unmark), {
    initialProps: { id: "alice" },
  });

  await act(
    /**
     * Applies the pending update before the test inspects the rendered state.
     * @returns the output passed back to the caller.
     */
    () => result.current.toggle("CA"));
  expect(mark).not.toHaveBeenCalled();
  rerender({ id: "sam" });
  await waitFor(
    /**
     * Retries until the expected render or request is observable.
     * @returns the output passed back to the caller.
     */
    () => expect(result.current.codes).toEqual(["NY"]));
  await act(/** Applies the pending update before the test inspects the rendered state. */ async () => {
    finishAlice(["CA"]);
  });

  expect(result.current.codes).toEqual(["NY"]);
  await act(
    /**
     * Applies the pending update before the test inspects the rendered state.
     * @returns the output passed back to the caller.
     */
    () => result.current.toggle("CA"));
  expect(mark).toHaveBeenCalledWith("sam", "CA");
  expect(unmark).not.toHaveBeenCalled();
});

/** Verifies that the page serializes writes through the optimistic snapshot. */
it("serializes writes through the optimistic snapshot", async () => {
  let finishWrite!: () => void;
  const slowWrite = new Promise<void>(
    /**
     * Captures or completes the asynchronous operation’s result.
     * @param resolve - completes the pending promise.
     */
    (resolve) => {
    finishWrite = resolve;
  });
  const read = vi.fn(/** Returns the deterministic value used by the test. @returns the fixture items or computed collection. */ async () => []);
  const mark = vi.fn(/** Returns the deterministic value used by the test. @returns the supplied slow write. */ () => slowWrite);
  const unmark = vi.fn(/** Records calls from the code being exercised. */ async () => {});
  const { result } = renderHook(
    /**
     * Renders the visit editor with the fixture inputs.
     * @returns the test render of the visit editor.
     */
    () => useVisitEditor("alice", read, mark, unmark));
  await waitFor(
    /**
     * Retries until the expected render or request is observable.
     * @returns the output passed back to the caller.
     */
    () => expect(result.current.codes).toEqual([]));

  act(/** Applies the pending update before the test inspects the rendered state. */ () => {
    void result.current.toggle("CA");
  });
  expect(result.current.busy).toBe(true);
  expect(result.current.codes).toEqual(["CA"]);
  await act(
    /**
     * Applies the pending update before the test inspects the rendered state.
     * @returns the output passed back to the caller.
     */
    () => result.current.toggle("CA"));
  expect(unmark).not.toHaveBeenCalled();
  await act(/** Applies the pending update before the test inspects the rendered state. */ async () => {
    finishWrite();
  });
  await act(
    /**
     * Applies the pending update before the test inspects the rendered state.
     * @returns the output passed back to the caller.
     */
    () => result.current.toggle("CA"));
  expect(unmark).toHaveBeenCalledWith("alice", "CA");
});
