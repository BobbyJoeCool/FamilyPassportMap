/** Provides a keyboard-operable way to edit the same visits shown on a map. */
import { useState } from "react";

interface VisitChecklistProps {
  kind: "state" | "country";
  places: readonly { code: string; name: string }[];
  visits: readonly string[];
  busy: boolean;
  onToggle: (code: string) => void;
}

/**
 * Renders a collapsed list of native visit checkboxes below the map.
 * @param props - the displayed places, visit codes, and mutation handler.
 * @returns the disclosure and visit checkboxes.
 */
export function VisitChecklist({ kind, places, visits, busy, onToggle }: VisitChecklistProps) {
  const [expanded, setExpanded] = useState(false);
  return (
    <details
      onToggle={
        /**
         * Tracks whether the native details controls are expanded.
         * @param event - the browser event that triggered the action.
         */
        (event) => setExpanded(event.currentTarget.open)}
      className="mt-4 rounded-lg border border-[var(--color-border)] p-3"
    >
      <summary className="cursor-pointer font-medium">Edit {kind} visits</summary>
      {expanded && (
        <fieldset
          aria-label={kind === "state" ? "State visits" : "Country visits"}
          aria-busy={busy}
          className="mt-3 grid gap-2 sm:grid-cols-2 md:grid-cols-3"
        >
          {places.map(
            /**
             * Displays and changes the visit state for one place.
             * @param props - the place's code and display name.
             * @returns the labeled checkbox bound to that place's visit state.
             */
            ({ code, name }) => (
            <label key={code} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={visits.includes(code)}
                aria-disabled={busy}
                onChange={/** Applies the visit change for this checkbox. */ () => onToggle(code)}
              />
              {name}
            </label>
          ))}
        </fieldset>
      )}
    </details>
  );
}
