/**
 * Category/zone strings MUST mirror the backend catalog exactly (this was
 * the inventory's #1 "no buildings show up" bug class — see
 * FRONTEND_INVENTORY.md §4). Verified against a live GET /api/catalog/buildings.
 */
export const CATEGORY_ENERGY_PRODUCTION: string = 'Energy Production';
export const CATEGORY_GRID_ASSET: string = 'Grid Asset';
export const CATEGORY_PUBLIC_FACILITY: string = 'Public Facility';
export const CATEGORY_COMMERCIAL: string = 'Commercial';
export const CATEGORY_HOUSING: string = 'Housing';
export const CATEGORY_POWER_PLANT: string = 'Power Plant';
export const CATEGORY_CITY_HIGHLIGHT: string = 'City Highlight';

/** Backend `Tile.zone` / `District.zone` enum values. */
export const ZONE_NONE: string = 'NONE';
export const ZONE_HOUSING: string = 'HOUSING';
export const ZONE_COMMERCIAL: string = 'COMMERCIAL';
export const ZONE_POWER_PLANT: string = 'POWER_PLANT';
export const ZONE_PUBLIC: string = 'PUBLIC';
export const ZONE_INDUSTRIAL: string = 'INDUSTRIAL';

/** Backend `Tile.terrain` enum values. */
export const TERRAIN_GRASS: string = 'GRASS';
export const TERRAIN_WATER: string = 'WATER';

export const TIME_OF_DAY_MORNING: string = 'morning';
export const TIME_OF_DAY_AFTERNOON: string = 'afternoon';
export const TIME_OF_DAY_EVENING: string = 'evening';
export const TIME_OF_DAY_NIGHT: string = 'night';
export const WEATHER_TYPE_SUNNY = 'sunny';
export const WEATHER_TYPE_MODERATE = 'moderate';
export const WEATHER_TYPE_OVERCAST = 'overcast';
export const WEATHER_TYPE_RAINY = 'rainy';

export const COAL_PLANT_ID = 40;
export const POWER_LINE_ID: number = 14;
export const BRIDGE_ID: number = 15;

/** Tech-tree institution gates (EVENTS_AND_BALANCE_REVIEW.md §b): a UNIVERSITY-branch tech
 *  requires a University placed; a LABORATORY-branch tech requires a Laboratory placed. */
export const UNIVERSITY_ID = 53;
export const LABORATORY_ID = 64;
