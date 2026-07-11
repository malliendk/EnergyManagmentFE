import {allowedZonesFor, isValidPlacement} from './zoning';
import {BuildingDTO} from '../dtos/buildingDTO';
import {Tile} from '../dtos/tile';
import {RawPlacement} from '../core/api/api-types';

function building(placement: RawPlacement | undefined, overrides: Partial<BuildingDTO> = {}): BuildingDTO {
  return {
    id: 1,
    name: 'Test',
    category: 'Housing',
    allowedZoneTypes: placement?.zones ?? [],
    raw: {id: 1, name: 'Test', category: 'Housing', placement} as any,
    ...overrides,
  } as BuildingDTO;
}

function tile(overrides: Partial<Tile> = {}): Tile {
  return {
    id: 0, col: 0, row: 0,
    terrain: 'GRASS', waterKind: null, zone: 'HOUSING',
    owned: true, explored: true, hasPowerLine: false, hasBridge: false,
    building: undefined,
    ...overrides,
  };
}

describe('isValidPlacement', () => {

  it('allows a building on any zone when placement.zones is ["ANY"]', () => {
    const b = building({zones: ['ANY']});
    expect(isValidPlacement(b, tile({zone: 'HOUSING'}))).toBeTrue();
    expect(isValidPlacement(b, tile({zone: 'COMMERCIAL'}))).toBeTrue();
    expect(isValidPlacement(b, tile({zone: 'NONE'}))).toBeTrue();
  });

  it('restricts a building to its listed zones', () => {
    const housingOnly = building({zones: ['HOUSING']});
    expect(isValidPlacement(housingOnly, tile({zone: 'HOUSING'}))).toBeTrue();
    expect(isValidPlacement(housingOnly, tile({zone: 'COMMERCIAL'}))).toBeFalse();
  });

  it('restricts a building to its listed terrains', () => {
    const landOnly = building({zones: ['ANY'], terrains: ['GRASS']});
    expect(isValidPlacement(landOnly, tile({terrain: 'GRASS'}))).toBeTrue();
    expect(isValidPlacement(landOnly, tile({terrain: 'WATER', zone: 'NONE'}))).toBeFalse();
  });

  it('restricts a water building to its listed water kinds', () => {
    const seaTurbine = building({zones: ['ANY'], terrains: ['WATER'], waterKinds: ['SEA']});
    expect(isValidPlacement(seaTurbine, tile({terrain: 'WATER', waterKind: 'SEA', zone: 'NONE'}))).toBeTrue();
    expect(isValidPlacement(seaTurbine, tile({terrain: 'WATER', waterKind: 'LAKE', zone: 'NONE'}))).toBeFalse();
  });

  it('treats a missing placement as unrestricted', () => {
    const noRule = building(undefined);
    expect(isValidPlacement(noRule, tile({zone: 'INDUSTRIAL'}))).toBeTrue();
  });

  it('treats an empty zones array as unrestricted by zone', () => {
    const b = building({zones: []});
    expect(isValidPlacement(b, tile({zone: 'COMMERCIAL'}))).toBeTrue();
  });
});

describe('allowedZonesFor', () => {

  it('returns the backend-driven zones', () => {
    const b = building({zones: ['HOUSING', 'COMMERCIAL']});
    expect(allowedZonesFor(b)).toEqual(['HOUSING', 'COMMERCIAL']);
  });

  it('falls back to ANY when the catalog sends no zones', () => {
    const b = building({zones: []});
    expect(allowedZonesFor(b)).toEqual(['ANY']);
  });
});
