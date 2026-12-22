/** Renders, labels, and colors the interactive US state shapes. */
import { useState } from "react";
import { geoCentroid } from "d3-geo";
import { ComposableMap, Geographies, Geography, Marker, Annotation } from "react-simple-maps";
import { FIPS_TO_USPS, US_STATES } from "@familypassportmap/shared";
import statesTopoJson from "us-atlas/states-10m.json";
import { MAP_BORDER } from "./mapStyles";

const UNVISITED_FILL = "#e5e5e5";
const UNMAPPED_FILL = "#f3f3f3"; // DC/territories — out of v1 scope, shown but not interactive

/** Lookup from USPS code to full state name. */
const CODE_TO_NAME: Record<string, string> = Object.fromEntries(
  US_STATES.map(
    /**
     * Extracts the place code for a lookup, list, or assertion.
     * @param s - the state reference or code being inspected.
     * @returns the place code or associated lookup entry.
     */
    (s) => [s.code, s.name]),
);

/**
 * States too compact to place a label inside (RI, DE): the abbreviation is rendered as an
 * Annotation with a connector line offset by [dx, dy] from the centroid. The offsets are
 * the shortest that keep the label over open water, at least 3 units off any coast (DE
 * also angles away from New Jersey so its label isn't read as NJ's).
 */
const ANNOTATION_OFFSETS: Record<string, [number, number]> = {
  RI: [10, 9.5],
  DE: [10, 8.5],
};

/**
 * Manual centroid nudges, in degrees [longitude, latitude], for states whose geographic
 * centroid doesn't land in a visually centered spot on the AlbersUsa projection (e.g. FL
 * panhandle, MI upper/lower peninsula, LA coastline). CA, VT, NH, CT, MA and NJ move the
 * label to the point farthest from the state's border on the projected map, so the label
 * sits fully inside even the narrow eastern states (MD's entry explains its own spot).
 */
const CENTROID_NUDGES: Record<string, [number, number]> = {
  FL: [1.5, -1],
  // MI: into the middle of the Lower Peninsula (the old nudge put it off the Upper Peninsula's edge).
  MI: [0.72, -1.58],
  LA: [-1, 0.5],
  HI: [1, 1],
  CA: [0.6, -1.21],
  VT: [0.03, 0.46],
  NH: [-0.1, -0.44],
  CT: [0.19, 0.03],
  MA: [-0.87, 0.13],
  NJ: [-0.21, -0.6],
  // MD is long and thin: placed where the wide "MD" label clears both the Potomac and
  // the Pennsylvania line, rather than at the point farthest from the border.
  MD: [-0.3, 0.41],
  ID: [0, 0.5],
  AK: [0, 0],
};

/** The in-state label size, in map units. */
const LABEL_FONT_SIZE = 9;

/**
 * States whose label only fits inside at a smaller size: at the normal size the letters
 * would touch the state's border.
 */
const SMALL_LABEL_FONT_SIZE = 7;
const SMALL_LABEL_STATES = new Set(["MA", "NJ", "MD"]);

interface UsMapProps {
  visitedStateCodes: string[];
  color: string;
  /** Omit for a read-only map (e.g. Compare view in Phase 3). */
  onToggleState?: (stateCode: string) => void;
}

/**
 * Parses a hex color string into its [R, G, B] components (0–255 each).
 * @param hex - a color string like "#a3c1f0" or "#fff".
 * @returns a three-element tuple of red, green, blue values.
 */
function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace("#", "");
  // Expand shorthand (#abc → #aabbcc).
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/**
 * Returns a text color (black or white) that will be legible over the given background,
 * using the WCAG relative-luminance formula.
 * @param bgHex - the background color as a hex string.
 * @returns "#ffffff" for dark backgrounds, "#333333" for light backgrounds.
 */
function contrastText(bgHex: string): string {
  const [r, g, b] = hexToRgb(bgHex);
  // WCAG relative luminance — gamma-correct each channel, then weight.
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.55 ? "#333333" : "#ffffff";
}

/**
 * Renders an interactive (or read-only) choropleth of the 50 US states, filled in the
 * given color for every state in `visitedStateCodes`. Each state shows its two-letter
 * abbreviation in a color that contrasts with the fill, and hovering over a state
 * shows a tooltip pill with the full state name.
 * @param visitedStateCodes - the state codes to render as visited.
 * @param color - the fill color used for visited states.
 * @param onToggleState - called with a state's code when it's clicked; omit to render
 * a non-interactive map.
 * @returns the rendered component.
 */
export function UsMap({ visitedStateCodes, color, onToggleState }: UsMapProps) {
  const [hoveredState, setHoveredState] = useState<string | null>(null);

  /** The contrast-aware text color for labels on visited states. */
  const visitedTextColor = contrastText(color);
  /** The contrast-aware text color for labels on unvisited (gray) states. */
  const unvisitedTextColor = contrastText(UNVISITED_FILL);

  return (
    <div className="relative">
      {/* Hover pill — floats above the map when a state is hovered */}
      {hoveredState && (
        <div
          className="absolute top-2 left-1/2 -translate-x-1/2 z-10 px-3 py-1 rounded-full text-sm font-semibold shadow-md pointer-events-none transition-opacity duration-150"
          style={{ backgroundColor: color, color: visitedTextColor }}
        >
          {CODE_TO_NAME[hoveredState] ?? hoveredState}
        </div>
      )}

      <ComposableMap projection="geoAlbersUsa" width={800} height={500}>
        <Geographies geography={statesTopoJson}>
          {
            /**
             * Renders the projected shapes and place labels for the current map.
             * @param props - the supplied inputs (geographies).
             * @returns the SVG layers for the current projection.
             */
            ({ geographies }) => (
            <>
              {/* Layer 1: filled state shapes */}
              {geographies.map(
                /**
                 * Looks up the USPS code before applying tracked state styling and interactions.
                 * @param geo - a state or territory shape from the atlas.
                 * @returns the tracked state shape or an inert background shape.
                 */
                (geo) => {
                const stateCode = FIPS_TO_USPS[geo.id as string];
                // This shape isn't one of the 50 tracked states (DC/territory) — render it
                // as a non-interactive placeholder rather than skipping it entirely.
                if (!stateCode) {
                  return <Geography key={geo.rsmKey} geography={geo} fill={UNMAPPED_FILL} style={{ default: { outline: "none" }, hover: { outline: "none" }, pressed: { outline: "none" } }} />;
                }

                const visited = visitedStateCodes.includes(stateCode);
                return (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    data-state-code={stateCode}
                    onClick={/** Toggles the selected map location when editing is enabled. */ () => onToggleState?.(stateCode)}
                    onMouseEnter={/** Shows the place name for this geography. */ () => setHoveredState(stateCode)}
                    onMouseLeave={/** Clears the hover label for this geography. */ () => setHoveredState(null)}
                    style={{
                      default: {
                        fill: visited ? color : UNVISITED_FILL,
                        stroke: MAP_BORDER,
                        strokeWidth: 0.5,
                        outline: "none",
                        cursor: onToggleState ? "pointer" : "default",
                      },
                      hover: {
                        fill: visited ? color : UNVISITED_FILL,
                        stroke: MAP_BORDER,
                        strokeWidth: 0.5,
                        outline: "none",
                        opacity: onToggleState ? 0.8 : 1,
                        cursor: onToggleState ? "pointer" : "default",
                      },
                      pressed: {
                        fill: visited ? color : UNVISITED_FILL,
                        stroke: MAP_BORDER,
                        strokeWidth: 0.5,
                        outline: "none",
                      },
                    }}
                  />
                );
              })}

              {/* Layer 2: state abbreviation labels — rendered after shapes so they sit on top */}
              {geographies.map(
                /**
                 * Positions a tracked state's label at its adjusted centroid or beside a callout line.
                 * @param geo - a state or territory shape from the atlas.
                 * @returns the USPS text label, or null if the shape has no visible label point.
                 */
                (geo) => {
                const stateCode = FIPS_TO_USPS[geo.id as string];
                // Skip unmapped territories/DC.
                if (!stateCode) return null;

                const centroid = geoCentroid(geo);
                // Skip states whose centroid falls outside the projection (shouldn't happen
                // with AlbersUsa, but guard against it).
                if (centroid[0] === 0 && centroid[1] === 0) return null;

                const visited = visitedStateCodes.includes(stateCode);
                const textColor = visited ? visitedTextColor : unvisitedTextColor;

                // Apply manual nudges for states whose centroid isn't visually centered.
                const nudge = CENTROID_NUDGES[stateCode];
                const adjustedCentroid: [number, number] = nudge
                  ? [centroid[0] + nudge[0], centroid[1] + nudge[1]]
                  : [centroid[0], centroid[1]];

                const offsets = ANNOTATION_OFFSETS[stateCode];
                // States too small for an inside label get an Annotation with a connector line.
                if (offsets) {
                  return (
                    <Annotation
                      key={`label-${stateCode}`}
                      subject={adjustedCentroid}
                      dx={offsets[0]}
                      dy={offsets[1]}
                      connectorProps={{ stroke: "#666", strokeWidth: 0.5 }}
                    >
                      <text
                        x={4}
                        textAnchor="start"
                        alignmentBaseline="middle"
                        style={{
                          fontSize: 8,
                          fontWeight: 600,
                          // The label sits off the map, over the page background, so it takes the
                          // theme's text color (white was invisible in light mode).
                          fill: "var(--color-text)",
                          pointerEvents: "none",
                        }}
                      >
                        {stateCode}
                      </text>
                    </Annotation>
                  );
                }

                // Regular states — label at the (nudged) centroid, smaller where space is tight.
                return (
                  <Marker key={`label-${stateCode}`} coordinates={adjustedCentroid}>
                    <text
                      textAnchor="middle"
                      alignmentBaseline="central"
                      style={{
                        fontSize: SMALL_LABEL_STATES.has(stateCode) ? SMALL_LABEL_FONT_SIZE : LABEL_FONT_SIZE,
                        fontWeight: 600,
                        fill: textColor,
                        pointerEvents: "none",
                      }}
                    >
                      {stateCode}
                    </text>
                  </Marker>
                );
              })}
            </>
          )}
        </Geographies>
      </ComposableMap>
    </div>
  );
}
