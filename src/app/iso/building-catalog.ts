import {StampMetrics} from './iso-projection';

/**
 * Per-building map footprints and stamp art.
 *
 * Footprints are in blocks (see iso-projection.ts: a parcel is 5×5 blocks).
 * Sizes follow city-builder convention (SimCity 2000 / Cities: Skylines):
 * detached house 2×2 is the reference plot; power plants dominate a full
 * parcel; substations sit between houses and plants; wind/solar farms are
 * spacing-dominated. The ten buildings with hand-authored isometric SVGs get
 * a `stamp`; everything else renders as a procedural iso box.
 *
 * Stamp anchorX/anchorY/fill were measured from the art geometry (lowest
 * solid point = base corner; ground span = horizontal extent of the lower
 * 45% of the geometry) and then hand-tuned against footprint-overlay renders.
 * Several stamps have viewBoxes with large empty margins, so these values
 * are NOT derivable from the viewBox alone.
 */

export interface BuildingStamp extends StampMetrics {
  url: string;
}

export interface BuildingMapDef {
  /** Footprint in blocks: w along u (columns), d along v (rows). */
  w: number;
  d: number;
  stamp?: BuildingStamp;
  /** Procedural box height in px, for buildings without stamp art. */
  boxHeight?: number;
}

const CATALOG: Record<number, BuildingMapDef> = {
  // --- Energy production ---
  1: { // Solar Field — utility-scale solar is land-hungry; art ground plane is 5:3
    w: 5, d: 3,
    stamp: { url: 'assets/photos/zonneveld.svg', viewBoxWidth: 442, viewBoxHeight: 278, anchorX: 0.647, anchorY: 0.978, fill: 1.17, sink: 2 },
  },
  2: { // Wind Turbine (onshore) — small bases, spacing-dominated footprint; blades overhang
    w: 3, d: 3,
    stamp: { url: 'assets/photos/windpark_op_land.svg', viewBoxWidth: 318, viewBoxHeight: 328, anchorX: 0.381, anchorY: 0.982, fill: 1.16, sink: 2 },
  },
  3: { // Sea-side Wind Turbine
    w: 3, d: 3,
    stamp: { url: 'assets/photos/windpark_op_zee.svg', viewBoxWidth: 267, viewBoxHeight: 318, anchorX: 0.360, anchorY: 0.981, fill: 1.10, sink: 2 },
  },

  // --- Grid assets ---
  10: { w: 1, d: 1, boxHeight: 10 }, // Distribution substation (disabled in backend, kept for mocks)
  11: { // Medium-Voltage Substation — fenced yard, half a house plot per side
    w: 2, d: 2,
    stamp: { url: 'assets/photos/middenspanningsstation_iso.svg', viewBoxWidth: 136, viewBoxHeight: 121, anchorX: 0.588, anchorY: 0.950, fill: 1.12, sink: 2 },
  },
  12: { // High-Voltage Substation — genuinely large switchyard; pylon overhangs right
    w: 4, d: 3,
    stamp: { url: 'assets/photos/hoogspanningsstation_iso.svg', viewBoxWidth: 492, viewBoxHeight: 290, anchorX: 0.581, anchorY: 0.979, fill: 1.03, sink: 2 },
  },
  14: { w: 1, d: 1 }, // Power Line — painted as a tile flag, not stamped

  // --- Housing ---
  20: { // Vrijstaand huis — house plus garden, the reference plot
    w: 2, d: 2,
    stamp: { url: 'assets/photos/vrijstaand-huis.svg', viewBoxWidth: 260, viewBoxHeight: 200, anchorX: 0.305, anchorY: 0.536, fill: 1.55, sink: 2 },
  },
  21: { // Twee onder één kap
    w: 3, d: 2,
    stamp: { url: 'assets/photos/twee_onder_een_kap.svg', viewBoxWidth: 214, viewBoxHeight: 190, anchorX: 0.658, anchorY: 0.966, fill: 1.02, sink: 2 },
  },
  22: { // Apartment building — tower plus grounds
    w: 4, d: 3,
    stamp: { url: 'assets/photos/appartement-complex.svg', viewBoxWidth: 260, viewBoxHeight: 220, anchorX: 0.420, anchorY: 0.573, fill: 1.15, sink: 2 },
  },
  23: { // Housing Block (rijtjeshuis) — terrace row spanning the parcel
    w: 5, d: 2,
    stamp: { url: 'assets/photos/rijtjeshuis.svg', viewBoxWidth: 280, viewBoxHeight: 160, anchorX: 0.450, anchorY: 0.665, fill: 1.40, sink: 2 },
  },

  // --- Commercial ---
  30: { w: 3, d: 3, boxHeight: 10 },  // Parking Lot — wide and flat
  31: { w: 3, d: 3, boxHeight: 62 },  // Office Complex
  32: { w: 5, d: 4, boxHeight: 34 },  // Industrial Zone

  // --- Power plants ---
  40: { // Kolencentrale — SC2000 scales its coal plant ~4× a house; full parcel here
    w: 5, d: 5,
    stamp: { url: 'assets/photos/kolencentrale_iso.svg', viewBoxWidth: 472, viewBoxHeight: 468, anchorX: 0.550, anchorY: 0.987, fill: 0.90, sink: -6 },
  },
  41: { w: 4, d: 4, boxHeight: 66 }, // Gascentrale
  42: { w: 4, d: 4, boxHeight: 60 }, // Waterstofcentrale
  43: { w: 4, d: 4, boxHeight: 72 }, // Kerncentrale

  // --- Public facilities ---
  50: { w: 3, d: 3, boxHeight: 46 }, // Town Hall
  51: { w: 2, d: 2, boxHeight: 30 }, // Library
  52: { w: 3, d: 2, boxHeight: 16 }, // Swimming Pool
  53: { w: 3, d: 3, boxHeight: 52 }, // Universiteit

  // --- City highlights ---
  60: { // Tropisch zwemparadijs — turquoise pool, water slide, cabana + palm
    w: 4, d: 4,
    stamp: { url: 'assets/photos/tropical-aqua-park-iso.svg', viewBoxWidth: 269.6, viewBoxHeight: 145, anchorX: 0.503, anchorY: 0.959, fill: 1.053, sink: 2 },
  },
  61: { // Pretpark — ferris wheel + candy-striped entrance gate + pennant bunting
    w: 5, d: 4,
    stamp: { url: 'assets/photos/theme-park-iso.svg', viewBoxWidth: 300, viewBoxHeight: 160, anchorX: 0.553, anchorY: 0.963, fill: 1.042, sink: 2 },
  },
  62: { // Snow World — indoor-ski-hall wedge roof (Ski Dubai-style), racing stripe + snowflake
    w: 4, d: 4,
    stamp: { url: 'assets/photos/snow-world-iso.svg', viewBoxWidth: 287.2, viewBoxHeight: 153.2, anchorX: 0.5, anchorY: 0.982, fill: 1.122, sink: 2 },
  },
  63: { // Shopping Resort — colorful storefront row, pylon sign, rooftop beach umbrella
    w: 4, d: 4,
    stamp: { url: 'assets/photos/shopping-resort-iso.svg', viewBoxWidth: 285.6, viewBoxHeight: 156, anchorX: 0.469, anchorY: 0.962, fill: 1.116, sink: 2 },
  },
  64: { // Laboratorium — clean paneled building under an oversized glass dome
    w: 3, d: 3,
    stamp: { url: 'assets/photos/laboratory-iso.svg', viewBoxWidth: 207.84, viewBoxHeight: 126.96, anchorX: 0.5, anchorY: 0.953, fill: 1.083, sink: 2 },
  },
};

const CATEGORY_DEFAULTS: Record<string, BuildingMapDef> = {
  'Housing': { w: 2, d: 2, boxHeight: 26 },
  'Commercial': { w: 3, d: 3, boxHeight: 40 },
  'Energy production': { w: 3, d: 3, boxHeight: 30 },
  'Energy Transport': { w: 2, d: 2, boxHeight: 14 },
  'Public Facility': { w: 3, d: 3, boxHeight: 40 },
  'City Highlight': { w: 4, d: 4, boxHeight: 44 },
  'Power Plant': { w: 4, d: 4, boxHeight: 64 },
};

const FALLBACK: BuildingMapDef = { w: 2, d: 2, boxHeight: 30 };

export function mapDefFor(buildingId: number, category?: string): BuildingMapDef {
  return CATALOG[buildingId] ?? CATEGORY_DEFAULTS[category ?? ''] ?? FALLBACK;
}
