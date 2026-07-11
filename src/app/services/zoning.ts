import {BuildingDTO} from '../dtos/buildingDTO';
import {Tile} from '../dtos/tile';

/**
 * Placement rule: whether `building` may go on `tile`.
 *
 * The backend now sends `BuildingDTO.raw.placement` (zones/terrains/
 * waterKinds — see catalog §BACKEND_ARCHITECTURE §5), so this is the single
 * uniform, backend-driven rule the inventory (§10.6) asked for — no more
 * per-name/per-category guess tables:
 *   - zone: placement.zones includes "ANY" or the tile's zone
 *   - terrain: placement.terrains (if given) must include the tile's terrain
 *   - water kind: on a WATER tile, placement.waterKinds (if given) must
 *     include the tile's waterKind
 * Occupancy is checked by the caller (a building never replaces another).
 */
export function isValidPlacement(building: BuildingDTO, tile: Tile): boolean {
  const placement = building.raw.placement;
  if (!placement) {
    return true;
  }
  const zones = placement.zones ?? [];
  if (zones.length > 0 && !zones.includes('ANY') && !zones.includes(tile.zone)) {
    return false;
  }
  const terrains = placement.terrains ?? [];
  if (terrains.length > 0 && !terrains.includes(tile.terrain)) {
    return false;
  }
  if (tile.terrain === 'WATER') {
    const waterKinds = placement.waterKinds ?? [];
    if (waterKinds.length > 0 && tile.waterKind && !waterKinds.includes(tile.waterKind)) {
      return false;
    }
  }
  return true;
}

/** Zone labels a building may be placed on, for UI display (e.g. tooltips). */
export function allowedZonesFor(building: BuildingDTO): string[] {
  return building.allowedZoneTypes.length > 0 ? building.allowedZoneTypes : ['ANY'];
}
