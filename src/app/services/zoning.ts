import {BuildingDTO} from '../dtos/buildingDTO';
import {
  CATEGORY_CITY_HIGHLIGHT,
  CATEGORY_COMMERCIAL,
  CATEGORY_ENERGY_PRODUCTION,
  CATEGORY_GRID_ASSET,
  CATEGORY_HOUSING,
  CATEGORY_POWER_PLANT,
  CATEGORY_PUBLIC_FACILITY,
  TILE_TYPE_COMMERCIAL,
  TILE_TYPE_ENERGY_TRANSPORT,
  TILE_TYPE_GRASSLAND,
  TILE_TYPE_HOUSING,
  TILE_TYPE_POWER_PLANT,
  TILE_TYPE_SEA,
} from '../constants/constants';

/**
 * Placement rule: which zone types a building may be placed on.
 *
 * The authoritative source is BuildingDTO.allowedZoneTypes (backend-driven,
 * uniform for every category). Until the backend sends it, the tables below
 * derive the same shape per building, so the validator has exactly ONE rule:
 * "tile.zoneType must be in allowedZonesFor(building)".
 *
 * Choices for the categories the spec left open:
 * - PUBLIC_BUILDING → Housing + Commercial: this preserves the game's existing
 *   behaviour (public facilities were offered on both residential and
 *   commercial tiles), which is a stronger signal than a Grassland guess.
 * - CITY_HIGHLIGHT → Grassland + Commercial: attractions sit in or near town.
 * - GRID_ASSET → Energy Transport per the table, PLUS Housing/Commercial/
 *   Grassland: no tile on the current map has the Energy Transport zone, so
 *   the strict table alone would make substations unplaceable.
 */
const BY_NAME: Record<string, string[]> = {
  'Sea-side Wind Turbine': [TILE_TYPE_SEA],
};

const BY_CATEGORY: Record<string, string[]> = {
  [CATEGORY_HOUSING]: [TILE_TYPE_HOUSING],
  [CATEGORY_COMMERCIAL]: [TILE_TYPE_COMMERCIAL],
  [CATEGORY_GRID_ASSET]: [TILE_TYPE_ENERGY_TRANSPORT, TILE_TYPE_HOUSING, TILE_TYPE_COMMERCIAL, TILE_TYPE_GRASSLAND],
  [CATEGORY_POWER_PLANT]: [TILE_TYPE_POWER_PLANT],
  [CATEGORY_ENERGY_PRODUCTION]: [TILE_TYPE_GRASSLAND],
  [CATEGORY_PUBLIC_FACILITY]: [TILE_TYPE_HOUSING, TILE_TYPE_COMMERCIAL],
  [CATEGORY_CITY_HIGHLIGHT]: [TILE_TYPE_GRASSLAND, TILE_TYPE_COMMERCIAL],
};

export function allowedZonesFor(building: BuildingDTO): string[] {
  if (building.allowedZoneTypes && building.allowedZoneTypes.length > 0) {
    return building.allowedZoneTypes;
  }
  return BY_NAME[building.name]
    ?? BY_CATEGORY[building.category]
    ?? [TILE_TYPE_GRASSLAND];
}
