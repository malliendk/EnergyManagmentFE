/**
 * Shared isometric projection for the city map.
 *
 * Every renderer that draws onto the map (terrain, building stamps, hover
 * ghosts, the future powerline overlay) must use these constants and helpers
 * so all art lands on the same grid.
 *
 * The world is measured in *blocks*: each backend tile ("parcel") is a
 * BLOCKS_PER_PARCEL × BLOCKS_PER_PARCEL square of blocks. Buildings occupy a
 * per-building footprint of w×d blocks inside their parcel, which is how
 * different buildings get different apparent sizes on equal-sized parcels.
 *
 * Projection: P(u, v, z) = [ORIGIN_X + (u - v) * BLOCK_HALF_W,
 *                           ORIGIN_Y + (u + v) * BLOCK_HALF_H - z]
 * u runs along the parcel-column axis (screen down-right),
 * v along the parcel-row axis (screen down-left), z is height in pixels.
 */

export const BLOCKS_PER_PARCEL = 5;

/**
 * Parcel grid size. Defaults to the fixture size the existing specs assume
 * (10×8); `configureGrid()` repoints every derived constant below to the
 * real backend map's parcel grid (`tiles` is `mapSize.cols × mapSize.rows`
 * parcels — see FRONTEND_INVENTORY.md §10.1). Real large-map camera/culling
 * is Phase F2's job (FRONTEND_ARCHITECTURE.md §4); this just keeps the
 * existing renderer correct instead of clipped/misaligned on real maps,
 * which range from 24×18 up to ~40×30.
 *
 * These are `let`, not `const`, so live ES-module bindings propagate the
 * update to every importer (iso-map, walk-projection, road-network, …)
 * without a restructuring pass.
 */
export let PARCEL_COLS = 10;
export let PARCEL_ROWS = 8;
export let GRID_COLS = PARCEL_COLS * BLOCKS_PER_PARCEL; // 50
export let GRID_ROWS = PARCEL_ROWS * BLOCKS_PER_PARCEL; // 40

export const BLOCK_HALF_W = 16;
export const BLOCK_HALF_H = 8;

/** Headroom above the top map corner so tall stamps are never clipped. */
const MARGIN_TOP = 150;
const MARGIN_SIDE = 40;
const MARGIN_BOTTOM = 70;

export let ORIGIN_X = MARGIN_SIDE + GRID_ROWS * BLOCK_HALF_W;
export let ORIGIN_Y = MARGIN_TOP;

export let WORLD_WIDTH = (GRID_COLS + GRID_ROWS) * BLOCK_HALF_W + 2 * MARGIN_SIDE;
export let WORLD_HEIGHT = (GRID_COLS + GRID_ROWS) * BLOCK_HALF_H + MARGIN_TOP + MARGIN_BOTTOM;

/** Repoints the grid to `parcelCols × parcelRows` (idempotent, cheap). */
export function configureGrid(parcelCols: number, parcelRows: number): void {
  if (parcelCols === PARCEL_COLS && parcelRows === PARCEL_ROWS) {
    return;
  }
  PARCEL_COLS = parcelCols;
  PARCEL_ROWS = parcelRows;
  GRID_COLS = PARCEL_COLS * BLOCKS_PER_PARCEL;
  GRID_ROWS = PARCEL_ROWS * BLOCKS_PER_PARCEL;
  ORIGIN_X = MARGIN_SIDE + GRID_ROWS * BLOCK_HALF_W;
  ORIGIN_Y = MARGIN_TOP;
  WORLD_WIDTH = (GRID_COLS + GRID_ROWS) * BLOCK_HALF_W + 2 * MARGIN_SIDE;
  WORLD_HEIGHT = (GRID_COLS + GRID_ROWS) * BLOCK_HALF_H + MARGIN_TOP + MARGIN_BOTTOM;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

export function project(u: number, v: number, z: number = 0): ScreenPoint {
  return {
    x: ORIGIN_X + (u - v) * BLOCK_HALF_W,
    y: ORIGIN_Y + (u + v) * BLOCK_HALF_H - z,
  };
}

/** Inverse of project() at ground level (z = 0). Returns fractional blocks. */
export function unproject(x: number, y: number): { u: number; v: number } {
  const dx = (x - ORIGIN_X) / BLOCK_HALF_W;
  const dy = (y - ORIGIN_Y) / BLOCK_HALF_H;
  return { u: (dy + dx) / 2, v: (dy - dx) / 2 };
}

/** Top-left block of a parcel, in block coordinates. */
export function parcelOrigin(parcelId: number): { u: number; v: number } {
  const col = parcelId % PARCEL_COLS;
  const row = Math.floor(parcelId / PARCEL_COLS);
  return { u: col * BLOCKS_PER_PARCEL, v: row * BLOCKS_PER_PARCEL };
}

/** Parcel id under a (possibly fractional) block coordinate, or null when off-map. */
export function parcelAt(u: number, v: number): number | null {
  if (u < 0 || v < 0 || u >= GRID_COLS || v >= GRID_ROWS) {
    return null;
  }
  const col = Math.floor(u / BLOCKS_PER_PARCEL);
  const row = Math.floor(v / BLOCKS_PER_PARCEL);
  return row * PARCEL_COLS + col;
}

/**
 * Anchor (top block) of a w×d footprint centered inside its parcel.
 * Offsets are floored so footprints stay aligned to the block grid.
 */
export function footprintAnchor(parcelId: number, w: number, d: number): { u: number; v: number } {
  const { u, v } = parcelOrigin(parcelId);
  return {
    u: u + Math.floor((BLOCKS_PER_PARCEL - w) / 2),
    v: v + Math.floor((BLOCKS_PER_PARCEL - d) / 2),
  };
}

/** SVG polygon points string for the ground diamond of a w×d area at block (u, v). */
export function diamondPoints(u: number, v: number, w: number, d: number): string {
  const top = project(u, v);
  const right = project(u + w, v);
  const bottom = project(u + w, v + d);
  const left = project(u, v + d);
  return `${top.x},${top.y} ${right.x},${right.y} ${bottom.x},${bottom.y} ${left.x},${left.y}`;
}

/**
 * Scaling/anchoring metrics of a pre-projected SVG stamp. anchorX/anchorY
 * locate the art's base bottom corner as fractions of the viewBox (measured
 * from the art geometry — see tools note in building-catalog.ts); fill scales
 * the stamp so its ground span matches the footprint diamond width; sink
 * nudges the baseline in px (negative lifts).
 */
export interface StampMetrics {
  viewBoxWidth: number;
  viewBoxHeight: number;
  anchorX: number;
  anchorY: number;
  fill: number;
  sink: number;
}

/**
 * Placement box for a pre-projected SVG stamp over a footprint: scaled
 * uniformly to `fill` × the footprint diamond width, positioned so the art's
 * base corner (anchorX/anchorY) lands on the footprint's bottom vertex.
 */
export function stampBox(
  anchorU: number,
  anchorV: number,
  w: number,
  d: number,
  stamp: StampMetrics,
): { x: number; y: number; width: number; height: number } {
  const width = (w + d) * BLOCK_HALF_W * stamp.fill;
  const height = (width * stamp.viewBoxHeight) / stamp.viewBoxWidth;
  const bottom = project(anchorU + w, anchorV + d);
  return {
    x: bottom.x - stamp.anchorX * width,
    y: bottom.y + stamp.sink - stamp.anchorY * height,
    width,
    height,
  };
}

/**
 * Painter's-order key: larger values draw in front. Sorting sprites by the
 * projected y of their footprint's bottom corner keeps overlapping stamps
 * stacked correctly.
 */
export function depthKey(anchorU: number, anchorV: number, w: number, d: number): number {
  return (anchorU + w + anchorV + d) * 1000 + anchorU;
}

/** Axis-aligned block-space window (Phase F2 camera/culling, §4). */
export interface BlockWindow {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

/**
 * Block-space window covering an SVG viewBox rectangle, expanded by `margin`
 * blocks and clamped to the current grid. Large maps (24×18 up to ~40×30 per
 * FRONTEND_ARCHITECTURE.md §4) generate far more terrain blocks/sprites than
 * are ever on screen at once; every render pipeline in iso-map filters
 * through this window before emitting SVG so pan/zoom stays cheap regardless
 * of total map size. The four viewBox corners are unprojected (an isometric
 * viewport is a diamond in block space, not an axis-aligned rectangle) and
 * bounded — this over-includes some off-screen blocks near the diamond's
 * corners, which is the right trade: a small render surplus beats visible
 * pop-in at the edges.
 */
export function visibleBlockWindow(
  viewX: number,
  viewY: number,
  viewW: number,
  viewH: number,
  margin: number = 3,
): BlockWindow {
  const corners = [
    unproject(viewX, viewY),
    unproject(viewX + viewW, viewY),
    unproject(viewX, viewY + viewH),
    unproject(viewX + viewW, viewY + viewH),
  ];
  const us = corners.map(c => c.u);
  const vs = corners.map(c => c.v);
  return {
    u0: Math.max(0, Math.floor(Math.min(...us) - margin)),
    v0: Math.max(0, Math.floor(Math.min(...vs) - margin)),
    u1: Math.min(GRID_COLS, Math.ceil(Math.max(...us) + margin)),
    v1: Math.min(GRID_ROWS, Math.ceil(Math.max(...vs) + margin)),
  };
}

/** True when a w×d footprint at (u, v) intersects a block window. */
export function windowIntersects(window: BlockWindow, u: number, v: number, w: number, d: number): boolean {
  return u + w > window.u0 && u < window.u1 && v + d > window.v0 && v < window.v1;
}
