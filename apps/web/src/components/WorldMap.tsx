/** Projects world and continent maps, labels countries, and draws microstate controls. */
import { useState } from "react";
import { geoCentroid, geoEqualEarth, geoPath, type GeoProjection } from "d3-geo";
import type { Feature, GeoJSON, Geometry, Polygon } from "geojson";
import { ComposableMap, Geographies, Geography, type ProjectionFunction } from "react-simple-maps";
import { COUNTRIES, ISO_NUMERIC_TO_ALPHA2, type Continent } from "@familypassportmap/shared";
import countriesTopoJson from "world-atlas/countries-50m.json";
import { MAP_BORDER } from "./mapStyles";

/** Which part of the world the map is framed on: the whole-world overview or one continent. */
export type WorldView = Continent | "World";

const MAP_WIDTH = 800;
const MAP_HEIGHT = 500;
const FRAME_PADDING = 12;

const UNVISITED_FILL = "#e5e5e5";
const UNMAPPED_FILL = "#f3f3f3"; // dependent territories, non-UN states, Antarctica — shown but inert

const UNVISITED_MARKER_FILL = "#d1d5db";
// One outline for every marker, visited or not, so dots read at the same size and a visited dot
// still stands out when it sits on its own same-colored polygon (e.g. Vatican City on Italy).
const MARKER_STROKE = "#6b7280";
const MARKER_RADIUS = 5;
const MARKER_HIT_RADIUS = 8;

/** Lookup from ISO alpha-2 code to the country's display name. */
const CODE_TO_NAME: Record<string, string> = Object.fromEntries(COUNTRIES.map(
  /**
   * Extracts the place code for a lookup, list, or assertion.
   * @param c - the country or recorded call currently being inspected.
   * @returns the place code or associated lookup entry.
   */
  (c) => [c.code, c.name]));

/** Lookup from ISO alpha-2 code to the country's ISO alpha-3 code, used as its map label. */
const CODE_TO_ALPHA3: Record<string, string> = Object.fromEntries(COUNTRIES.map(
  /**
   * Extracts the place code for a lookup, list, or assertion.
   * @param c - the country or recorded call currently being inspected.
   * @returns the place code or associated lookup entry.
   */
  (c) => [c.code, c.alpha3]));

/** Label font size in SVG units: very small in the World overview, slightly larger when zoomed. */
const WORLD_LABEL_SIZE = 6;
const CONTINENT_LABEL_SIZE = 9;
/** Label color on unvisited (light-gray) countries; visited ones use a contrast-aware color. */
const UNVISITED_LABEL_COLOR = "#374151";

/** Lookup from ISO alpha-2 code to the country's continent. */
const CODE_TO_CONTINENT: Record<string, Continent> = Object.fromEntries(COUNTRIES.map(
  /**
   * Extracts the place code for a lookup, list, or assertion.
   * @param c - the country or recorded call currently being inspected.
   * @returns the place code or associated lookup entry.
   */
  (c) => [c.code, c.continent]));

/**
 * Capital `[lon, lat]` for every country too small to click as a polygon in its own continent's
 * view — total projected area under 15 square units in the 800×500 frame, measured against
 * `countries-50m.json` — plus Tuvalu, which has no polygon at all. Each gets a clickable dot.
 */
const MICRO_STATE_MARKERS: Record<string, [number, number]> = {
  // Africa
  CV: [-23.51, 14.93], // Praia
  KM: [43.26, -11.7], // Moroni
  MU: [57.5, -20.16], // Port Louis
  SC: [55.45, -4.62], // Victoria
  ST: [6.73, 0.34], // São Tomé
  // Asia
  BH: [50.59, 26.23], // Manama
  MV: [73.51, 4.18], // Malé
  SG: [103.82, 1.35], // Singapore
  // Europe
  AD: [1.52, 42.51], // Andorra la Vella
  LI: [9.52, 47.14], // Vaduz
  MC: [7.42, 43.74], // Monaco
  MT: [14.51, 35.9], // Valletta
  SM: [12.45, 43.94], // San Marino
  VA: [12.45, 41.9], // Vatican City
  // North America
  AG: [-61.85, 17.12], // St. John's
  BB: [-59.62, 13.1], // Bridgetown
  DM: [-61.39, 15.3], // Roseau
  GD: [-61.75, 12.05], // St. George's
  KN: [-62.72, 17.3], // Basseterre
  LC: [-61.0, 14.01], // Castries
  VC: [-61.23, 13.16], // Kingstown
  // Oceania
  FM: [158.16, 6.92], // Palikir
  KI: [173.03, 1.33], // South Tarawa
  MH: [171.38, 7.09], // Majuro
  NR: [166.92, -0.55], // Yaren
  PW: [134.62, 7.5], // Ngerulmud
  TO: [-175.2, -21.14], // Nuku'alofa
  TV: [179.19, -8.52], // Funafuti
  WS: [-171.76, -13.83], // Apia
};

/**
 * SVG-unit `[dx, dy]` offsets for markers whose capitals sit too close together to click
 * separately. The Lesser Antilles are fanned out into a north-to-south column in the Atlantic
 * (x ≈ 760, 15 units apart), each with a connector line back to its true location. Derived from
 * the current North America entry in `VIEWPORTS` — re-derive these if that viewport changes.
 */
const MARKER_OFFSETS: Record<string, [number, number]> = {
  KN: [54, -31],
  AG: [49, -17],
  DM: [44, -18],
  LC: [41, -14],
  VC: [42, -6],
  BB: [32, 8],
  GD: [45, 14],
};

/**
 * Each continent's viewport as a `[west, south, east, north]` lon/lat bounding box. `east` may
 * exceed 180 so a box can cross the antimeridian (Oceania). Hand-tuned so each continent's
 * tracked countries are fully in frame without far-flung overseas territories (French Guiana,
 * the Azores, Easter Island) dragging the view out.
 */
const VIEWPORTS: Record<Continent, [number, number, number, number]> = {
  Africa: [-20, -36, 53, 38],
  Asia: [25, -12, 150, 56],
  Europe: [-25, 34, 45, 71],
  "North America": [-170, 6, -52, 72],
  Oceania: [110, -48, 190, 14],
  "South America": [-82, -56, -34, 13],
};

/**
 * Builds a GeoJSON MultiPoint tracing the perimeter of a lon/lat box. Sampling the edges
 * (rather than just the four corners) lets `fitExtent` account for how the projection curves
 * lines of latitude and longitude.
 * @param box - the `[west, south, east, north]` bounding box.
 * @returns a MultiPoint feature along the box's edges.
 * @param props - the supplied inputs.
 */
function boxOutline([west, south, east, north]: [number, number, number, number]): GeoJSON {
  const steps = 16;
  const coordinates: [number, number][] = [];
  // Walk each edge in `steps` increments: along the south and north edges in longitude, and
  // along the west and east edges in latitude.
  for (let i = 0; i <= steps; i++) {
    const lon = west + ((east - west) * i) / steps;
    const lat = south + ((north - south) * i) / steps;
    coordinates.push([lon, south], [lon, north], [west, lat], [east, lat]);
  }
  return { type: "MultiPoint", coordinates };
}

/**
 * Builds the fixed projection for one view. Continents are rotated so the box's center
 * longitude becomes the central meridian (which keeps Oceania contiguous across the
 * antimeridian), then fitted to the map frame.
 * @param view - the view to build a projection for.
 * @returns a d3 Equal Earth projection framed on that view.
 */
function buildProjection(view: WorldView): GeoProjection {
  const extent: [[number, number], [number, number]] = [
    [FRAME_PADDING, FRAME_PADDING],
    [MAP_WIDTH - FRAME_PADDING, MAP_HEIGHT - FRAME_PADDING],
  ];

  // The overview fits the whole globe, with the default (unrotated) central meridian.
  if (view === "World") {
    return geoEqualEarth().fitExtent(extent, { type: "Sphere" });
  }

  const box = VIEWPORTS[view];
  const centerLon = (box[0] + box[2]) / 2;
  return geoEqualEarth().rotate([-centerLon, 0]).fitExtent(extent, boxOutline(box));
}

/**
 * One prebuilt projection per view. Built once at module load so each view's projection keeps
 * a stable identity — react-simple-maps recomputes every path whenever the projection changes.
 */
const PROJECTIONS = Object.fromEntries(
  (["World", ...Object.keys(VIEWPORTS)] as WorldView[]).map(
    /**
     * Builds the representation for each entry.
     * @param view - the selected map framing.
     * @returns the converted record or lookup entry.
     */
    (view) => [view, buildProjection(view)]),
) as Record<WorldView, GeoProjection>;

/** Where to draw one country's code in a given view, and at what size. */
interface CountryLabel {
  code: string;
  x: number;
  y: number;
  fontSize: number;
}

/** Label layouts per view, computed on first use — the geometry never changes between renders. */
const LABEL_CACHE = new Map<WorldView, CountryLabel[]>();

/**
 * Returns the label font size for a view.
 * @param view - the current view.
 * @returns the font size in SVG units.
 */
function labelSize(view: WorldView): number {
  return view === "World" ? WORLD_LABEL_SIZE : CONTINENT_LABEL_SIZE;
}

/**
 * Lays out the code labels for a view. Each label sits at the geographic center of the
 * country's largest polygon as drawn in that view, so countries with far-flung parts (France
 * with French Guiana, the US with Alaska) are labeled on their main landmass. The spherical
 * center is projected rather than taking the on-screen centroid: a polygon cut in two at the
 * edge of a rotated view (Pakistan in the North America view) would otherwise get a centroid
 * averaged into the middle of the frame.
 *
 * Which countries get a label:
 * - A code "fits" when the polygon's bounding box is wide and tall enough for three letters at
 *   the view's font size and the polygon has enough area to hold them (long, thin countries like
 *   Chile have a wide-enough box but no room).
 * - In a continent view, every country of that continent is labeled, in the World overview's
 *   small print when its code doesn't fit.
 * - Everything else (the World overview, and neighboring continents' countries) is labeled only
 *   where the code fits and doesn't overlap a label already placed, biggest countries first.
 * - Micro-states showing a dot in this view are skipped; they're labeled beside their dot.
 * @param view - the view to lay labels out for.
 * @param geographies - the topology's country features, as react-simple-maps provides them.
 * @returns the labels to draw, each with its position and font size.
 */
function labelsFor(view: WorldView, geographies: Feature<Geometry>[]): CountryLabel[] {
  const cached = LABEL_CACHE.get(view);
  // Already computed for this view — reuse it rather than re-measuring every polygon.
  if (cached) return cached;

  const path = geoPath(PROJECTIONS[view]);
  const fontSize = labelSize(view);
  const textWidth = fontSize * 1.9; // three capital letters run roughly 1.9× the font size wide

  // Find each country's largest polygon (by on-screen area) across all its geometries — some
  // countries span several geometries (id "036") or are MultiPolygons of many islands.
  const largest = new Map<string, { area: number; polygon: Polygon }>();
  for (const geo of geographies) {
    const code = geo.id ? ISO_NUMERIC_TO_ALPHA2[geo.id as string] : undefined;
    // Untracked shapes get no label, and micro-states showing a dot are labeled at the dot.
    if (!code || hasMarkerInView(code, view)) continue;

    const { geometry } = geo;
    // Break a MultiPolygon into its individual polygons; a plain Polygon is its own only part.
    const polygons: Polygon[] =
      geometry.type === "MultiPolygon"
        ? geometry.coordinates.map(
          /**
           * Builds the representation for each entry.
           * @param coordinates - the projected map coordinates.
           * @returns the converted record or lookup entry.
           */
          (coordinates) => ({ type: "Polygon", coordinates }))
        : geometry.type === "Polygon"
          ? [geometry]
          : [];
    // Keep whichever polygon covers the most screen area for this country so far.
    for (const polygon of polygons) {
      const area = path.area(polygon);
      if (area > (largest.get(code)?.area ?? -1)) largest.set(code, { area, polygon });
    }
  }

  // Measure every candidate: where its label would go, and whether the code fits inside.
  const candidates: (CountryLabel & { area: number; fits: boolean; required: boolean })[] = [];
  for (const [code, { area, polygon }] of largest) {
    const point = PROJECTIONS[view](geoCentroid(polygon));
    // Skip labels that can't be projected or would sit outside the frame.
    if (!point) continue;
    const [x, y] = point;
    if (!(x >= 0 && x <= MAP_WIDTH && y >= 0 && y <= MAP_HEIGHT)) continue;

    const [[x0, y0], [x1, y1]] = path.bounds(polygon);
    // Needs a box wide and tall enough for the text, and at least ~1.5× the text's own area.
    const fits =
      x1 - x0 >= textWidth + 2 && y1 - y0 >= fontSize + 1 && area >= textWidth * fontSize * 1.5;
    const required = CODE_TO_CONTINENT[code] === view;
    // Neither focused on nor roomy enough — no label at all.
    if (!fits && !required) continue;
    candidates.push({ code, x, y, fontSize: fits ? fontSize : WORLD_LABEL_SIZE, area, fits, required });
  }

  // Place required labels first, then the rest from the biggest country down, so a small
  // country never crowds out a big neighbor's code.
  candidates.sort(
    /**
     * Orders the current entries for consistent display.
     * @param a - the first entry in the comparison.
     * @param b - the second entry in the comparison.
     * @returns the relative order of the two entries.
     */
    (a, b) => Number(b.required) - Number(a.required) || b.area - a.area);
  const labels: CountryLabel[] = [];
  // Collision boxes are padded wider than the fit estimate: bold capitals render a little wider
  // than 1.9× the font size, and codes that merely touch are still hard to read.
  /**
   * Estimates the space required for a world map code label at this font size.
   * @param size - the label or image size.
   * @returns the approximate label width in map coordinates.
   */
  const boxWidth = (size: number) => size * 2.4;
  for (const candidate of candidates) {
    const halfWidth = boxWidth(candidate.fontSize) / 2;
    const halfHeight = candidate.fontSize / 2;
    // An optional label that would overlap one already placed is dropped instead of colliding.
    const collides =
      !candidate.required &&
      labels.some(
        /**
         * Checks for overlap before adding an optional label to the map.
         * @param placed - an already accepted label and its bounds information.
         * @returns true when the two labels' bounding boxes intersect.
         */
        (placed) =>
          Math.abs(placed.x - candidate.x) < halfWidth + boxWidth(placed.fontSize) / 2 &&
          Math.abs(placed.y - candidate.y) < halfHeight + placed.fontSize / 2,
      );
    if (collides) continue;
    labels.push({ code: candidate.code, x: candidate.x, y: candidate.y, fontSize: candidate.fontSize });
  }

  LABEL_CACHE.set(view, labels);
  return labels;
}

/**
 * Whether a country is drawn as a micro-state dot in the given view.
 * @param code - the country's ISO alpha-2 code.
 * @param view - the current view.
 * @returns true if the country has a marker and the view is zoomed to its continent.
 */
function hasMarkerInView(code: string, view: WorldView): boolean {
  return code in MICRO_STATE_MARKERS && CODE_TO_CONTINENT[code] === view;
}

interface WorldMapProps {
  visitedCountryCodes: string[];
  color: string;
  view: WorldView;
  /** Omit for a read-only map (e.g. World Compare). Ignored in the "World" overview. */
  onToggleCountry?: (countryCode: string) => void;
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
 * Returns a text color (dark or white) that will be legible over the given background.
 * @param bgHex - the background color as a hex string.
 * @returns "#ffffff" for dark backgrounds, "#333333" for light backgrounds.
 */
function contrastText(bgHex: string): string {
  const [r, g, b] = hexToRgb(bgHex);
  // Perceived brightness — weight each channel by how strongly the eye responds to it.
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.55 ? "#333333" : "#ffffff";
}

/**
 * Renders the world map framed on either the whole world or one continent, filling every
 * visited country in the given color. Hovering a tracked country shows its name; clicking
 * one toggles it, but only when a handler is provided and a continent (not the World
 * overview) is selected. Countries outside the selected continent stay clickable if visible.
 * In a continent view, that continent's micro-states also get a dot at their capital, following
 * the same hover/click rules as polygons. Countries are labeled with their ISO alpha-3 code —
 * in very small print in the World overview (only where the code fits), slightly larger when
 * zoomed to a continent.
 * @param visitedCountryCodes - the ISO alpha-2 codes to render as visited.
 * @param color - the fill color used for visited countries.
 * @param view - "World" for the overview, or the continent to zoom to.
 * @param onToggleCountry - called with a country's code when it's clicked; omit for a
 * read-only map.
 * @returns the rendered component.
 */
export function WorldMap({ visitedCountryCodes, color, view, onToggleCountry }: WorldMapProps) {
  const [hoveredCountry, setHoveredCountry] = useState<string | null>(null);

  const interactive = Boolean(onToggleCountry) && view !== "World";
  const pillTextColor = contrastText(color);

  return (
    <div className="relative">
      {/* Hover pill — floats above the map when a country is hovered */}
      {hoveredCountry && (
        <div
          className="absolute top-2 left-1/2 -translate-x-1/2 z-10 px-3 py-1 rounded-full text-sm font-semibold shadow-md pointer-events-none"
          style={{ backgroundColor: color, color: pillTextColor }}
        >
          {CODE_TO_NAME[hoveredCountry] ?? hoveredCountry}
        </div>
      )}

      <ComposableMap
        // react-simple-maps v3 uses a function-valued `projection` as the projection itself,
        // but its type definitions describe a factory — cast to satisfy them.
        projection={PROJECTIONS[view] as unknown as ProjectionFunction}
        width={MAP_WIDTH}
        height={MAP_HEIGHT}
        className="rounded-lg bg-[var(--color-bg-card)]"
      >
        <Geographies geography={countriesTopoJson}>
          {
            /**
             * Renders the projected shapes and place labels for the current map.
             * @param props - the supplied inputs (geographies).
             * @returns the SVG layers for the current projection.
             */
            ({ geographies }) => (
            <>
            {/* Layer 1: one shape per topology geometry. Keyed by rsmKey, since some geometries
                have no id and id "036" is shared by two of them. */}
            {geographies.map(
              /**
               * Looks up the ISO code before giving the geography visit styling or interactions.
               * @param geo - the country or territory shape from the atlas.
               * @returns the tracked country shape or an inert background shape.
               */
              (geo) => {
              const countryCode = geo.id ? ISO_NUMERIC_TO_ALPHA2[geo.id as string] : undefined;

              // Not one of the 195 tracked countries (territory, non-UN state, Antarctica, or a
              // geometry with no id) — render it as inert background.
              if (!countryCode) {
                const inert = { fill: UNMAPPED_FILL, stroke: MAP_BORDER, strokeWidth: 0.5, outline: "none" };
                return (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    style={{ default: inert, hover: inert, pressed: inert }}
                  />
                );
              }

              const fill = visitedCountryCodes.includes(countryCode) ? color : UNVISITED_FILL;
              const base = {
                fill,
                stroke: MAP_BORDER,
                strokeWidth: 0.5,
                outline: "none",
                cursor: interactive ? "pointer" : "default",
              };
              return (
                <Geography
                  key={geo.rsmKey}
                  geography={geo}
                  data-country-code={countryCode}
                  onClick={/** Toggles the selected map location when editing is enabled. */ () => {
                    // Clicks only count when zoomed into a continent with a handler attached.
                    if (interactive) onToggleCountry?.(countryCode);
                  }}
                  onMouseEnter={/** Shows the place name for this geography. */ () => setHoveredCountry(countryCode)}
                  onMouseLeave={/** Clears the hover label for this geography. */ () => setHoveredCountry(null)}
                  style={{
                    default: base,
                    hover: { ...base, opacity: interactive ? 0.8 : 1 },
                    pressed: base,
                  }}
                />
              );
            })}

            {/* Layer 2: country codes, drawn after the shapes so they sit on top. Which
                countries get one, and at what size, is decided per view by labelsFor. */}
            {labelsFor(view, geographies).map(
              /**
               * Tints an in-view country label using that country's visited state.
               * @param label - the country label with its projected position.
               * @returns the SVG text overlay for the label.
               */
              (label) => {
              const visited = visitedCountryCodes.includes(label.code);
              return (
                <text
                  key={`label-${label.code}`}
                  x={label.x}
                  y={label.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  style={{
                    fontSize: label.fontSize,
                    fontWeight: 600,
                    fill: visited ? pillTextColor : UNVISITED_LABEL_COLOR,
                    pointerEvents: "none",
                  }}
                >
                  {CODE_TO_ALPHA3[label.code]}
                </text>
              );
            })}
            </>
          )}
        </Geographies>

        {/* Micro-state markers for the selected continent, drawn on top of the shapes. None in
            the World overview, where nothing is clickable and 29 dots would only clutter. */}
        {view !== "World" &&
          Object.entries(MICRO_STATE_MARKERS)
            .filter(
              /**
               * Limits microstate markers to the continent currently in view.
               * @param entry - a country code and its marker coordinates.
               * @returns true when the country is on the selected continent.
               */
              ([countryCode]) => CODE_TO_CONTINENT[countryCode] === view)
            .map(
              /**
               * Plots the capital and any offset needed to avoid crowded markers.
               * @param entry - a microstate's country code and capital coordinates.
               * @returns the labeled SVG marker, or null if its location cannot be projected.
               */
              ([countryCode, coordinates]) => {
              const point = PROJECTIONS[view](coordinates);
              // A point the projection can't place (shouldn't happen for in-view capitals) is skipped.
              if (!point) return null;

              const [x, y] = point;
              const [dx, dy] = MARKER_OFFSETS[countryCode] ?? [0, 0];
              const offset = dx !== 0 || dy !== 0;
              const visited = visitedCountryCodes.includes(countryCode);
              // Three letters need ~2× the font size; flip the label left if it won't fit on the right.
              const labelOnLeft = x + dx + MARKER_RADIUS + 2 + CONTINENT_LABEL_SIZE * 2 > MAP_WIDTH;
              return (
                <g key={`marker-${countryCode}`}>
                  {/* Crowded markers are drawn away from their capital, so show where they belong. */}
                  {offset && (
                    <>
                      <line x1={x} y1={y} x2={x + dx} y2={y + dy} stroke={MARKER_STROKE} strokeWidth={0.5} />
                      <circle cx={x} cy={y} r={1.2} fill={MARKER_STROKE} />
                    </>
                  )}
                  <circle
                    cx={x + dx}
                    cy={y + dy}
                    r={MARKER_RADIUS}
                    fill={visited ? color : UNVISITED_MARKER_FILL}
                    stroke={MARKER_STROKE}
                    strokeWidth={1}
                    pointerEvents="none"
                  />
                  {/* The dot's country code, beside it — flipped to the left side if it would
                      run off the right edge of the frame. A halo in the card color keeps it
                      legible over land, ocean, and the connector lines alike. */}
                  <text
                    x={labelOnLeft ? x + dx - MARKER_RADIUS - 2 : x + dx + MARKER_RADIUS + 2}
                    y={y + dy}
                    textAnchor={labelOnLeft ? "end" : "start"}
                    dominantBaseline="central"
                    stroke="var(--color-bg-card)"
                    strokeWidth={2.5}
                    paintOrder="stroke"
                    style={{
                      fontSize: CONTINENT_LABEL_SIZE,
                      fontWeight: 600,
                      fill: "var(--color-text)",
                      pointerEvents: "none",
                    }}
                  >
                    {CODE_TO_ALPHA3[countryCode]}
                  </text>
                  {/* Invisible, larger hit area so the dot is easier to hover and tap. */}
                  <circle
                    cx={x + dx}
                    cy={y + dy}
                    r={MARKER_HIT_RADIUS}
                    fill="transparent"
                    data-country-code={countryCode}
                    style={{ cursor: interactive ? "pointer" : "default" }}
                    onClick={/** Toggles the selected map location when editing is enabled. */ () => {
                      // Same rule as polygons: only a continent view with a handler toggles.
                      if (interactive) onToggleCountry?.(countryCode);
                    }}
                    onMouseEnter={/** Shows the place name for this geography. */ () => setHoveredCountry(countryCode)}
                    onMouseLeave={/** Clears the hover label for this geography. */ () => setHoveredCountry(null)}
                  />
                </g>
              );
            })}
      </ComposableMap>
    </div>
  );
}
