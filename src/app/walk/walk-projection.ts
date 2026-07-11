import {Tile, tileShadeKey} from '../dtos/tile';
import {
  BLOCK_HALF_H,
  BLOCKS_PER_PARCEL,
  GRID_COLS,
  GRID_ROWS,
  footprintAnchor,
  parcelAt,
  parcelOrigin,
} from '../iso/iso-projection';
import {mapDefFor} from '../iso/building-catalog';

/**
 * Maps the iso renderer's (u, v) block grid onto the 3D walk world:
 * worldX = u · BLOCK_WORLD_SIZE, worldZ = v · BLOCK_WORLD_SIZE, worldY = up.
 * All sizing derives from the same catalog metrics the iso view uses, so a
 * building stands in 3D exactly where (and how big) it reads in iso view.
 * Pure data helpers only — Three.js never leaks in here, and
 * iso-projection.ts stays untouched and 2D-only.
 */

/** One block edge in world meters. A parcel is 20 m; the map is 200×160 m. */
export const BLOCK_WORLD_SIZE = 4;
export const EYE_HEIGHT = 1.7;
export const WORLD_WIDTH = GRID_COLS * BLOCK_WORLD_SIZE;
export const WORLD_DEPTH = GRID_ROWS * BLOCK_WORLD_SIZE;

/**
 * Iso z-pixels → meters. A block's screen depth is 2·BLOCK_HALF_H px for
 * BLOCK_WORLD_SIZE meters, so procedural boxHeight px convert at the same
 * rate (62 px office → 15.5 m ≈ five storeys).
 */
export const METERS_PER_ISO_PX = BLOCK_WORLD_SIZE / (2 * BLOCK_HALF_H);

export interface Aabb {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export interface BuildingPlacement3D {
  tileId: number;
  buildingId: number;
  name: string;
  color: string;
  centerX: number;
  centerZ: number;
  kind: 'billboard' | 'box';
  /** billboard: transparent quad with the stamp art, Y-rotated to face the player */
  stampUrl?: string;
  quadWidth?: number;
  quadHeight?: number;
  /** quad center Y so the art's measured ground line sits at world y = 0 */
  quadCenterY?: number;
  /** box: procedural volume for buildings without stamp art */
  boxW?: number;
  boxH?: number;
  boxD?: number;
  aabb: Aabb;
}

export function blockToWorld(u: number, v: number): { x: number; z: number } {
  return {x: u * BLOCK_WORLD_SIZE, z: v * BLOCK_WORLD_SIZE};
}

export function worldToBlock(x: number, z: number): { u: number; v: number } {
  return {u: x / BLOCK_WORLD_SIZE, v: z / BLOCK_WORLD_SIZE};
}

export function placementFor(tile: Tile): BuildingPlacement3D | null {
  if (!tile.building) {
    return null;
  }
  const def = mapDefFor(tile.building.id, tile.building.category);
  const anchor = footprintAnchor(tile.id, def.w, def.d);
  const centerX = (anchor.u + def.w / 2) * BLOCK_WORLD_SIZE;
  const centerZ = (anchor.v + def.d / 2) * BLOCK_WORLD_SIZE;

  if (def.stamp) {
    const stamp = def.stamp;
    // The stamp shows the building corner-on (45°): its measured ground span
    // (viewBoxWidth / fill art-units) equals the footprint's diagonal extent
    // (w+d)/√2 blocks. That fixes meters-per-art-unit; width/height follow.
    const quadWidth = stamp.fill * (def.w + def.d) * BLOCK_WORLD_SIZE / Math.SQRT2;
    const scale = quadWidth / stamp.viewBoxWidth;
    const quadHeight = stamp.viewBoxHeight * scale;
    // anchorY is the ground line as a fraction of the art height; position
    // the quad so that line sits at y = 0 (crop padding dips underground).
    const quadCenterY = (stamp.anchorY - 0.5) * quadHeight;
    const height = stamp.anchorY * quadHeight;
    return {
      tileId: tile.id,
      buildingId: tile.building.id,
      name: tile.building.name,
      color: tile.building.color,
      centerX, centerZ,
      kind: 'billboard',
      stampUrl: stamp.url,
      quadWidth, quadHeight, quadCenterY,
      aabb: footprintAabb(anchor.u, anchor.v, def.w, def.d, height, 0.75),
    };
  }

  const boxH = (def.boxHeight ?? 30) * METERS_PER_ISO_PX;
  // same 0.4-block inset per side the iso procedural box uses
  const inset = 0.8 / Math.max(def.w, def.d);
  const boxW = def.w * BLOCK_WORLD_SIZE * (1 - inset);
  const boxD = def.d * BLOCK_WORLD_SIZE * (1 - inset);
  return {
    tileId: tile.id,
    buildingId: tile.building.id,
    name: tile.building.name,
    color: tile.building.color,
    centerX, centerZ,
    kind: 'box',
    boxW, boxH, boxD,
    aabb: footprintAabb(anchor.u, anchor.v, def.w, def.d, boxH, 1 - inset),
  };
}

function footprintAabb(u: number, v: number, w: number, d: number,
                       height: number, scale: number): Aabb {
  const cx = (u + w / 2) * BLOCK_WORLD_SIZE;
  const cz = (v + d / 2) * BLOCK_WORLD_SIZE;
  const halfW = (w * BLOCK_WORLD_SIZE * scale) / 2;
  const halfD = (d * BLOCK_WORLD_SIZE * scale) / 2;
  return {minX: cx - halfW, maxX: cx + halfW, minZ: cz - halfD, maxZ: cz + halfD, height};
}

export function placementsFor(tiles: Tile[]): BuildingPlacement3D[] {
  return tiles.map(placementFor).filter((p): p is BuildingPlacement3D => p !== null);
}

/**
 * Parcel ids the player may not enter (shoreline blocks the water).
 * F1 scope only: every WATER tile blocks movement, river/lake/sea alike, with
 * no bridge-crossing exception yet. FRONTEND_ARCHITECTURE.md §4 flags the
 * real rewrite (block WATER except where `hasBridge === true`) as Phase F2
 * work, once the water/bridge rendering exists to make a bridge visible.
 */
export function seaParcelIds(tiles: Tile[]): Set<number> {
  return new Set(tiles.filter(tile => tile.terrain === 'WATER').map(tile => tile.id));
}

/** True when (x, z) is on the map and not inside a sea parcel. */
export function isWalkable(x: number, z: number, sea: Set<number>): boolean {
  const {u, v} = worldToBlock(x, z);
  const parcelId = parcelAt(u, v);
  return parcelId !== null && !sea.has(parcelId);
}

/**
 * Spawn at the map center at eye height, facing the densest cluster of
 * placed buildings (or straight up-grid on an empty map). The iso view has
 * no camera position to translate from, so a fixed predictable spawn wins.
 */
export function spawnPoint(tiles: Tile[]): { x: number; z: number; yaw: number } {
  const x = (GRID_COLS / 2) * BLOCK_WORLD_SIZE;
  const z = (GRID_ROWS / 2) * BLOCK_WORLD_SIZE;
  const placements = placementsFor(tiles);
  if (placements.length === 0) {
    return {x, z, yaw: 0};
  }
  const tx = placements.reduce((s, p) => s + p.centerX, 0) / placements.length;
  const tz = placements.reduce((s, p) => s + p.centerZ, 0) / placements.length;
  // forward = (sin yaw, cos yaw); yaw 0 looks toward +Z
  return {x, z, yaw: Math.atan2(tx - x, tz - z)};
}

/** Every block of the grid with its shade key — input for the merged ground mesh. */
export function terrainBlocks(tiles: Tile[]): { u: number; v: number; zoneType: string }[] {
  const blocks: { u: number; v: number; zoneType: string }[] = [];
  for (const tile of tiles) {
    const origin = parcelOrigin(tile.id);
    const zoneType = tileShadeKey(tile);
    for (let du = 0; du < BLOCKS_PER_PARCEL; du++) {
      for (let dv = 0; dv < BLOCKS_PER_PARCEL; dv++) {
        blocks.push({u: origin.u + du, v: origin.v + dv, zoneType});
      }
    }
  }
  return blocks;
}
