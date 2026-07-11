import {deriveRoadSegments, isRoadRelevant, RoadSegment} from './road-network.service';
import {Tile} from '../dtos/tile';
import {BuildingInGame} from '../dtos/buildingInGame';
import {
  CATEGORY_COMMERCIAL,
  CATEGORY_ENERGY_PRODUCTION,
  CATEGORY_HOUSING,
  CATEGORY_POWER_PLANT,
  CATEGORY_PUBLIC_FACILITY,
} from '../constants/constants';

function tile(id: number, category?: string): Tile {
  return {
    id, col: id % 10, row: Math.floor(id / 10),
    terrain: 'GRASS', waterKind: null, zone: 'HOUSING',
    owned: true, explored: true, hasBridge: false,
    building: category
      ? ({
          id: 1, instanceId: id, tileId: id, name: 'B', category, color: '', canBePurchased: true,
          description: '', energyProduction: 0, energyConsumption: 0, environmentalScore: 0,
          goldIncome: 0, gridCapacity: 0, housing: 0, housingRequirement: 0, imageUri: '', modelUrl: '',
          researchIncome: 0, popularityCost: 0, popularityIncome: 0, price: 0, solarPanelAmount: 0,
          solarPanelCapacity: 0, productionScale: 1, raw: {} as any,
        } as BuildingInGame)
      : undefined,
    hasPowerLine: false,
  };
}

// --- helpers mirroring the lattice encoding in road ids: road-<o>-<cx>-<cy>
function segmentCorners(seg: RoadSegment): [number, number] {
  const [, o, cx, cy] = seg.id.split('-');
  const c = (x: number, y: number) => y * 11 + x;
  return o === 'v'
    ? [c(+cx, +cy), c(+cx, +cy + 1)]
    : [c(+cx, +cy), c(+cx + 1, +cy)];
}

function isOneNetwork(segments: RoadSegment[]): boolean {
  if (segments.length <= 1) {
    return true;
  }
  const parent = new Map<number, number>();
  const find = (i: number): number => {
    while (parent.get(i) !== i) {
      parent.set(i, parent.get(parent.get(i)!)!);
      i = parent.get(i)!;
    }
    return i;
  };
  for (const seg of segments) {
    const [a, b] = segmentCorners(seg);
    if (!parent.has(a)) parent.set(a, a);
    if (!parent.has(b)) parent.set(b, b);
    parent.set(find(a), find(b));
  }
  const roots = new Set([...parent.keys()].map(find));
  return roots.size === 1;
}

/** the building's parcel has at least one road piece along its own boundary */
function hasFrontage(parcelId: number, segments: RoadSegment[]): boolean {
  const col = parcelId % 10;
  const row = Math.floor(parcelId / 10);
  const lotEdges = new Set([
    `road-v-${col}-${row}`, `road-v-${col + 1}-${row}`,
    `road-h-${col}-${row}`, `road-h-${col}-${row + 1}`,
  ]);
  return segments.some(seg => lotEdges.has(seg.id));
}

describe('road network derivation', () => {

  it('marks homes, shops, public facilities as road-relevant; infrastructure not', () => {
    expect(isRoadRelevant(tile(0, CATEGORY_HOUSING))).toBeTrue();
    expect(isRoadRelevant(tile(0, CATEGORY_COMMERCIAL))).toBeTrue();
    expect(isRoadRelevant(tile(0, CATEGORY_PUBLIC_FACILITY))).toBeTrue();
    expect(isRoadRelevant(tile(0, CATEGORY_ENERGY_PRODUCTION))).toBeFalse();
    expect(isRoadRelevant(tile(0, CATEGORY_POWER_PLANT))).toBeFalse();
    expect(isRoadRelevant(tile(0))).toBeFalse();
  });

  it('lays a street on the shared boundary of two horizontally adjacent homes', () => {
    const segments = deriveRoadSegments([tile(16, CATEGORY_HOUSING), tile(17, CATEGORY_HOUSING)]);
    expect(segments.length).toBe(1);
    const seg = segments[0];
    expect(seg.id).toBe('road-v-7-1');
    // parcels 16|17 share the boundary at u = 7·5 = 35; strip 1 block wide
    expect(seg.u0).toBe(34.5);
    expect(seg.w).toBe(1);
    expect(seg.v0).toBe(5);
    expect(seg.d).toBe(5);
    expect(seg.axis).toBe('v');
  });

  it('lays a street between vertically adjacent buildings', () => {
    const segments = deriveRoadSegments([tile(16, CATEGORY_HOUSING), tile(26, CATEGORY_HOUSING)]);
    expect(segments.length).toBe(1);
    const seg = segments[0];
    expect(seg.id).toBe('road-h-6-2');
    // rows 1|2 share the boundary at v = 2·5 = 10
    expect(seg.v0).toBe(9.5);
    expect(seg.d).toBe(1);
    expect(seg.u0).toBe(30);
    expect(seg.w).toBe(5);
    expect(seg.axis).toBe('u');
  });

  it('connects mixed categories (house next to a library)', () => {
    const segments = deriveRoadSegments([tile(16, CATEGORY_HOUSING), tile(17, CATEGORY_PUBLIC_FACILITY)]);
    expect(segments.length).toBe(1);
  });

  it('builds nothing for a lone building or a home next to infrastructure', () => {
    expect(deriveRoadSegments([tile(16, CATEGORY_HOUSING)]).length).toBe(0);
    expect(deriveRoadSegments([tile(16, CATEGORY_HOUSING), tile(17, CATEGORY_ENERGY_PRODUCTION)]).length).toBe(0);
  });

  it('forms a crossroads inside a 2×2 cluster', () => {
    const cluster = [
      tile(16, CATEGORY_HOUSING), tile(17, CATEGORY_HOUSING),
      tile(26, CATEGORY_HOUSING), tile(27, CATEGORY_PUBLIC_FACILITY),
    ];
    const ids = deriveRoadSegments(cluster).map(s => s.id).sort();
    expect(ids).toEqual(['road-h-6-2', 'road-h-7-2', 'road-v-7-1', 'road-v-7-2']);
  });

  it('routes a street between two distant buildings, with frontage for both', () => {
    // parcels 16 and 19 sit three parcels apart in the same row
    const segments = deriveRoadSegments([tile(16, CATEGORY_HOUSING), tile(19, CATEGORY_COMMERCIAL)]);
    expect(segments.length).toBe(4); // 2 connecting pieces + 2 frontage pieces
    expect(isOneNetwork(segments)).toBeTrue();
    expect(hasFrontage(16, segments)).toBeTrue();
    expect(hasFrontage(19, segments)).toBeTrue();
  });

  it('routes around the row edge instead of wrapping (9 and 10 are not neighbours)', () => {
    const segments = deriveRoadSegments([tile(9, CATEGORY_HOUSING), tile(10, CATEGORY_HOUSING)]);
    // a real path across the map — 8 pieces along the row boundary + 2 frontage
    expect(segments.length).toBe(10);
    expect(isOneNetwork(segments)).toBeTrue();
    expect(hasFrontage(9, segments)).toBeTrue();
    expect(hasFrontage(10, segments)).toBeTrue();
  });

  it('joins a cluster and a far-away building into one network', () => {
    const city = [
      tile(16, CATEGORY_HOUSING), tile(17, CATEGORY_HOUSING),
      tile(26, CATEGORY_HOUSING), tile(27, CATEGORY_PUBLIC_FACILITY),
      tile(50, CATEGORY_COMMERCIAL), // col 0, row 5 — far corner
    ];
    const segments = deriveRoadSegments(city);
    expect(segments.length).toBeGreaterThan(4);
    expect(isOneNetwork(segments)).toBeTrue();
    for (const id of [16, 17, 26, 27, 50]) {
      expect(hasFrontage(id, segments)).withContext(`frontage for parcel ${id}`).toBeTrue();
    }
  });

  it('reuses existing streets instead of building parallel ones', () => {
    // three buildings in a row: 16-17 adjacent, 19 distant. The 19 connection
    // must extend from the existing street, not create a disjoint spur.
    const segments = deriveRoadSegments([
      tile(16, CATEGORY_HOUSING), tile(17, CATEGORY_HOUSING), tile(19, CATEGORY_HOUSING),
    ]);
    expect(isOneNetwork(segments)).toBeTrue();
    expect(hasFrontage(19, segments)).toBeTrue();
  });
});
