import {
  TILE_TYPE_COMMERCIAL,
  TILE_TYPE_ENERGY_TRANSPORT,
  TILE_TYPE_GRASSLAND,
  TILE_TYPE_HOUSING,
  TILE_TYPE_POWER_PLANT,
  TILE_TYPE_SEA,
} from '../constants/constants';

/**
 * The terrain palette: 4 shades per zone, one picked per block via
 * jitterIndex so the ground gets a subtle texture. Shared verbatim between
 * the isometric SVG renderer and the first-person 3D renderer so both views
 * read as the same city.
 */
export const ZONE_SHADES: Record<string, string[]> = {
  [TILE_TYPE_GRASSLAND]: ['#8fb56a', '#87ae61', '#96bb72', '#82a95c'],
  [TILE_TYPE_SEA]: ['#4a8fc7', '#4489c0', '#5297cd', '#3f83ba'],
  [TILE_TYPE_HOUSING]: ['#cdb98f', '#c6b287', '#d3bf96', '#c0ac81'],
  [TILE_TYPE_COMMERCIAL]: ['#a9b0b7', '#a2a9b0', '#b0b7be', '#9ba2a9'],
  [TILE_TYPE_POWER_PLANT]: ['#6a6d70', '#64676a', '#707376', '#5e6164'],
  [TILE_TYPE_ENERGY_TRANSPORT]: ['#b5a684', '#ae9f7d', '#bcad8b', '#a79876'],
};

export const DEFAULT_ZONE = TILE_TYPE_GRASSLAND;

/** Deterministic per-block shade pick — same hash in both renderers. */
export function jitterIndex(u: number, v: number, length: number): number {
  const noise = Math.sin(u * 127.1 + v * 311.7) * 43758.5453;
  return Math.abs(Math.floor((noise - Math.floor(noise)) * length)) % length;
}

export function blockShade(zoneType: string, u: number, v: number): string {
  const shades = ZONE_SHADES[zoneType] ?? ZONE_SHADES[DEFAULT_ZONE];
  return shades[jitterIndex(u, v, shades.length)];
}
