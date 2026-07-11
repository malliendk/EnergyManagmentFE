import {BuildingInGame} from './buildingInGame';

export type Terrain = 'GRASS' | 'WATER';
export type WaterKind = 'RIVER' | 'LAKE' | 'SEA';
export type ZoneType = 'NONE' | 'HOUSING' | 'COMMERCIAL' | 'POWER_PLANT' | 'PUBLIC' | 'INDUSTRIAL';

/** A parcel, straight off the backend `Tile` schema plus the enriched `building`. */
export interface Tile {
  id: number;
  col: number;
  row: number;
  terrain: Terrain;
  waterKind: WaterKind | null;
  zone: ZoneType;
  owned: boolean;
  explored: boolean;
  hasPowerLine: boolean;
  hasBridge: boolean;
  building: BuildingInGame | undefined;
}

/**
 * Terrain/zone shading + placement rules used to key on the old flat
 * `zoneType` string ("Sea"/"Grassland"/"Housing"/…). The new backend splits
 * that into `terrain` + `zone`; this derives an equivalent single key: water
 * wins over zone (a WATER tile shades/blocks as water regardless of zone).
 */
export function tileShadeKey(tile: Tile): Terrain | ZoneType {
  return tile.terrain === 'WATER' ? 'WATER' : tile.zone;
}
