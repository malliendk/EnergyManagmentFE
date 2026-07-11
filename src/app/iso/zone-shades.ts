import {Tile, tileShadeKey} from '../dtos/tile';
import {
  TERRAIN_WATER,
  ZONE_COMMERCIAL,
  ZONE_HOUSING,
  ZONE_INDUSTRIAL,
  ZONE_NONE,
  ZONE_POWER_PLANT,
  ZONE_PUBLIC,
} from '../constants/constants';

/**
 * The terrain palette: 4 shades per terrain/zone key, one picked per block
 * via jitterIndex so the ground gets a subtle texture. Shared verbatim
 * between the isometric SVG renderer and the first-person 3D renderer so
 * both views read as the same city. Keyed directly by the backend's
 * `Tile.terrain`/`Tile.zone` enum values (see `tileShadeKey`).
 */
export const ZONE_SHADES: Record<string, string[]> = {
  [ZONE_NONE]: ['#8fb56a', '#87ae61', '#96bb72', '#82a95c'],
  [TERRAIN_WATER]: ['#4a8fc7', '#4489c0', '#5297cd', '#3f83ba'],
  [ZONE_HOUSING]: ['#cdb98f', '#c6b287', '#d3bf96', '#c0ac81'],
  [ZONE_COMMERCIAL]: ['#a9b0b7', '#a2a9b0', '#b0b7be', '#9ba2a9'],
  [ZONE_POWER_PLANT]: ['#6a6d70', '#64676a', '#707376', '#5e6164'],
  [ZONE_PUBLIC]: ['#b5a684', '#ae9f7d', '#bcad8b', '#a79876'],
  [ZONE_INDUSTRIAL]: ['#9a9686', '#938f80', '#a09c8c', '#8c8879'],
};

export const DEFAULT_ZONE = ZONE_NONE;

/** Deterministic per-block shade pick — same hash in both renderers. */
export function jitterIndex(u: number, v: number, length: number): number {
  const noise = Math.sin(u * 127.1 + v * 311.7) * 43758.5453;
  return Math.abs(Math.floor((noise - Math.floor(noise)) * length)) % length;
}

export function shadeFor(key: string, u: number, v: number): string {
  const shades = ZONE_SHADES[key] ?? ZONE_SHADES[DEFAULT_ZONE];
  return shades[jitterIndex(u, v, shades.length)];
}

/** Convenience: shade for a tile's block, using its terrain/zone key. */
export function blockShade(tile: Tile, u: number, v: number): string {
  return shadeFor(tileShadeKey(tile), u, v);
}
