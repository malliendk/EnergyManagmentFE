import {computeRoadBonuses, frontageParcelIds, roadBonusFor} from './road-bonus.service';
import {deriveRoadSegments, deriveFootpaths, sidewalkRects} from './road-network.service';
import {Tile} from '../dtos/tile';
import {BuildingInGame} from '../dtos/buildingInGame';
import {
  CATEGORY_CITY_HIGHLIGHT,
  CATEGORY_COMMERCIAL,
  CATEGORY_HOUSING,
  CATEGORY_POWER_PLANT,
  CATEGORY_PUBLIC_FACILITY,
} from '../constants/constants';

function building(category: string, name: string, tileId: number): BuildingInGame {
  return {
    id: 1, instanceId: tileId, tileId, name, category, color: '', canBePurchased: true,
    description: '', energyProduction: 0, energyConsumption: 0, environmentalScore: 0,
    goldIncome: 0, gridCapacity: 0, housing: 0, housingRequirement: 0, imageUri: '', modelUrl: '',
    researchIncome: 0, popularityCost: 0, popularityIncome: 0, price: 0, solarPanelAmount: 0,
    solarPanelCapacity: 0, productionScale: 1, raw: {} as any,
  };
}

function tile(id: number, category?: string, name = 'B'): Tile {
  return {
    // col/row mirror the default 10x8 test grid road-network.ts assumes (no configureGrid() in specs)
    id, col: id % 10, row: Math.floor(id / 10),
    terrain: 'GRASS', waterKind: null, zone: 'HOUSING',
    owned: true, explored: true, hasBridge: false,
    building: category ? building(category, name, id) : undefined,
    hasPowerLine: false,
  };
}

describe('road bonuses', () => {

  it('rewards each category per the design table', () => {
    expect(roadBonusFor('Detached House', CATEGORY_HOUSING).popularityIncome).toBe(2);
    expect(roadBonusFor('Office Complex', CATEGORY_COMMERCIAL).goldIncome).toBe(25);
    expect(roadBonusFor('Library', CATEGORY_PUBLIC_FACILITY).researchIncome).toBe(10);
    expect(roadBonusFor('University', CATEGORY_PUBLIC_FACILITY).researchIncome).toBe(20);
    const townHall = roadBonusFor('Town Hall', CATEGORY_PUBLIC_FACILITY);
    expect(townHall.goldIncome).toBeGreaterThan(0);
    expect(townHall.popularityIncome).toBeGreaterThan(0);
    expect(townHall.researchIncome).toBeGreaterThan(0);
    expect(townHall.environmentalScore).toBeGreaterThan(0);
    expect(roadBonusFor('Theme Park', CATEGORY_CITY_HIGHLIGHT).goldIncome).toBe(15);
    expect(roadBonusFor('Coal Plant', CATEGORY_POWER_PLANT).goldIncome).toBe(0);
  });

  it('derives frontage parcels from segment lattice ids', () => {
    // street between parcels 16|17 borders exactly those two parcels
    const segments = deriveRoadSegments([tile(16, CATEGORY_HOUSING), tile(17, CATEGORY_HOUSING)]);
    const frontage = frontageParcelIds(segments);
    expect(frontage.has(16)).toBeTrue();
    expect(frontage.has(17)).toBeTrue();
    expect(frontage.has(26)).toBeFalse();
  });

  it('totals bonuses only over connected buildings', () => {
    const tiles = [
      tile(16, CATEGORY_HOUSING),               // connected pair → +2 pop each
      tile(17, CATEGORY_PUBLIC_FACILITY, 'Library'), // connected → +10 research
      tile(75, CATEGORY_HOUSING),               // placed but isolated...
    ];
    // NOTE: with network connection, 75 also gets routed and earns frontage
    const segments = deriveRoadSegments(tiles);
    const report = computeRoadBonuses(tiles, segments);
    expect(report.connectedCount).toBe(3);
    expect(report.totals.popularityIncome).toBe(4);
    expect(report.totals.researchIncome).toBe(10);
    expect(report.perParcel.get(16)!.popularityIncome).toBe(2);
  });

  it('pays nothing when there are no roads', () => {
    const tiles = [tile(16, CATEGORY_HOUSING)]; // lone building → no roads
    const report = computeRoadBonuses(tiles, deriveRoadSegments(tiles));
    expect(report.connectedCount).toBe(0);
    expect(report.totals.popularityIncome).toBe(0);
  });
});

describe('road furnishing', () => {

  const footprint = () => ({u: 31, v: 6, w: 2, d: 2}); // house centered in parcel 16

  it('flanks a street with two sidewalks', () => {
    const segments = deriveRoadSegments([tile(16, CATEGORY_HOUSING), tile(17, CATEGORY_HOUSING)]);
    const sidewalks = sidewalkRects(segments[0]);
    expect(sidewalks.length).toBe(2);
    // vertical street at u0=34.5..35.5 → sidewalks hug both sides
    expect(sidewalks[0].u0).toBeCloseTo(34.2, 6);
    expect(sidewalks[1].u0).toBeCloseTo(35.5, 6);
    expect(sidewalks[0].d).toBe(5);
  });

  it('lays a footpath from a connected building to its street', () => {
    const tiles = [tile(16, CATEGORY_HOUSING), tile(17, CATEGORY_HOUSING)];
    const segments = deriveRoadSegments(tiles);
    const paths = deriveFootpaths(tiles, segments, t => t.id === 16 ? footprint() : {u: 36, v: 6, w: 2, d: 2});
    const path16 = paths.find(p => p.id === 'path-16')!;
    // house east face at u=33, street inner edge at u=34.5 → path spans between
    expect(path16.u0).toBe(33);
    expect(path16.w).toBeCloseTo(1.5, 6);
    expect(path16.v0).toBeCloseTo(6.7, 6); // centered on the facade
  });

  it('skips the footpath when the building abuts its street', () => {
    const tiles = [tile(16, CATEGORY_HOUSING), tile(17, CATEGORY_HOUSING)];
    const segments = deriveRoadSegments(tiles);
    // footprint reaching the parcel edge (rijtjeshuis-like, w=5)
    const paths = deriveFootpaths(tiles, segments, () => ({u: 30, v: 6, w: 5, d: 2}));
    expect(paths.find(p => p.id === 'path-16')).toBeUndefined();
  });
});
