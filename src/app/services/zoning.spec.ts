import {allowedZonesFor} from './zoning';
import {BuildingDTO} from '../dtos/buildingDTO';
import {
  CATEGORY_ENERGY_PRODUCTION,
  CATEGORY_HOUSING,
  CATEGORY_POWER_PLANT,
  CATEGORY_PUBLIC_FACILITY,
  TILE_TYPE_COMMERCIAL,
  TILE_TYPE_GRASSLAND,
  TILE_TYPE_HOUSING,
  TILE_TYPE_POWER_PLANT,
  TILE_TYPE_SEA,
} from '../constants/constants';

function building(overrides: Partial<BuildingDTO>): BuildingDTO {
  return {id: 1, name: 'Test', category: CATEGORY_HOUSING, ...overrides} as BuildingDTO;
}

describe('allowedZonesFor', () => {

  it('prefers the backend-driven allowedZoneTypes field when present', () => {
    const b = building({allowedZoneTypes: [TILE_TYPE_SEA, TILE_TYPE_GRASSLAND], category: CATEGORY_HOUSING});
    expect(allowedZonesFor(b)).toEqual([TILE_TYPE_SEA, TILE_TYPE_GRASSLAND]);
  });

  it('ignores an empty allowedZoneTypes array and falls back', () => {
    const b = building({allowedZoneTypes: [], category: CATEGORY_HOUSING});
    expect(allowedZonesFor(b)).toEqual([TILE_TYPE_HOUSING]);
  });

  it('routes energy production per building: sea turbine to Sea, others to Grassland', () => {
    const seaTurbine = building({name: 'Sea-side Wind Turbine', category: CATEGORY_ENERGY_PRODUCTION});
    const solarField = building({name: 'Solar Field', category: CATEGORY_ENERGY_PRODUCTION});
    expect(allowedZonesFor(seaTurbine)).toEqual([TILE_TYPE_SEA]);
    expect(allowedZonesFor(solarField)).toEqual([TILE_TYPE_GRASSLAND]);
  });

  it('restricts power plants to the Power Plant zone', () => {
    const plant = building({name: 'Gascentrale', category: CATEGORY_POWER_PLANT});
    expect(allowedZonesFor(plant)).toEqual([TILE_TYPE_POWER_PLANT]);
  });

  it('keeps public facilities on Housing and Commercial (existing game behaviour)', () => {
    const library = building({name: 'Library', category: CATEGORY_PUBLIC_FACILITY});
    expect(allowedZonesFor(library)).toEqual([TILE_TYPE_HOUSING, TILE_TYPE_COMMERCIAL]);
  });

  it('falls back to Grassland for unknown categories', () => {
    const odd = building({name: 'Mystery', category: 'Unknown'});
    expect(allowedZonesFor(odd)).toEqual([TILE_TYPE_GRASSLAND]);
  });
});
