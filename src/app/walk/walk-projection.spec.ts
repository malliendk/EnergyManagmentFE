import {
  BLOCK_WORLD_SIZE,
  METERS_PER_ISO_PX,
  WORLD_DEPTH,
  WORLD_WIDTH,
  blockToWorld,
  isWalkable,
  placementFor,
  placementsFor,
  seaParcelIds,
  spawnPoint,
  terrainBlocks,
  worldToBlock,
} from './walk-projection';
import {Tile} from '../dtos/tile';
import {BuildingInGame} from '../dtos/buildingInGame';
import {GRID_COLS, GRID_ROWS} from '../iso/iso-projection';

type Kind = 'Housing' | 'Commercial' | 'Grassland' | 'Sea';

function tile(id: number, kind: Kind, building?: Partial<BuildingInGame>): Tile {
  return {
    id, col: id % 10, row: Math.floor(id / 10),
    terrain: kind === 'Sea' ? 'WATER' : 'GRASS',
    waterKind: kind === 'Sea' ? 'SEA' : null,
    zone: kind === 'Housing' ? 'HOUSING' : kind === 'Commercial' ? 'COMMERCIAL' : 'NONE',
    owned: true, explored: true, hasBridge: false, hasPowerLine: false,
    building: building ? ({
      id: 20, instanceId: id, tileId: id, name: 'B', category: 'Housing', color: '#123456',
      canBePurchased: true, description: '', energyProduction: 0, energyConsumption: 0,
      environmentalScore: 0, goldIncome: 0, gridCapacity: 0, housing: 0, housingRequirement: 0,
      imageUri: '', modelUrl: '', researchIncome: 0, popularityCost: 0, popularityIncome: 0,
      price: 0, solarPanelAmount: 0, solarPanelCapacity: 0, productionScale: 1, raw: {} as any,
      ...building,
    } as BuildingInGame) : undefined,
  };
}

describe('walk-projection', () => {

  it('maps blocks to world meters and back', () => {
    expect(blockToWorld(10, 4)).toEqual({x: 10 * BLOCK_WORLD_SIZE, z: 4 * BLOCK_WORLD_SIZE});
    const round = worldToBlock(10 * BLOCK_WORLD_SIZE, 4 * BLOCK_WORLD_SIZE);
    expect(round.u).toBeCloseTo(10, 9);
    expect(round.v).toBeCloseTo(4, 9);
    expect(WORLD_WIDTH).toBe(GRID_COLS * BLOCK_WORLD_SIZE);
    expect(WORLD_DEPTH).toBe(GRID_ROWS * BLOCK_WORLD_SIZE);
  });

  it('gives a stamp building a billboard at its footprint center with realistic height', () => {
    // Vrijstaand huis id 20: 2×2 footprint centered in parcel 16 (col 6, row 1)
    const p = placementFor(tile(16, 'Housing', {id: 20}))!;
    expect(p.kind).toBe('billboard');
    // footprintAnchor(16, 2, 2) = block (31, 6); center = (32, 7)
    expect(p.centerX).toBe(32 * BLOCK_WORLD_SIZE);
    expect(p.centerZ).toBe(7 * BLOCK_WORLD_SIZE);
    // human-scaled: a detached house reads 5–12 m tall
    expect(p.aabb.height).toBeGreaterThan(5);
    expect(p.aabb.height).toBeLessThan(12);
    // ground line: quad bottom must dip below y=0 by the crop margin only
    expect(p.quadCenterY! + p.quadHeight! / 2).toBeCloseTo(p.aabb.height, 6);
  });

  it('gives a catalog-box building a box scaled from boxHeight px', () => {
    // Office Complex id 31: 3×3, boxHeight 62 px
    const p = placementFor(tile(41, 'Commercial', {id: 31, category: 'Commercial'}))!;
    expect(p.kind).toBe('box');
    expect(p.boxH).toBeCloseTo(62 * METERS_PER_ISO_PX, 6);
    expect(p.boxH).toBeGreaterThan(10); // a real office block, not a shed
    expect(p.aabb.maxX - p.aabb.minX).toBeLessThan(3 * BLOCK_WORLD_SIZE);
  });

  it('returns no placement for empty tiles and collects all placements', () => {
    expect(placementFor(tile(0, 'Grassland'))).toBeNull();
    const all = placementsFor([tile(16, 'Housing', {id: 20}), tile(0, 'Grassland')]);
    expect(all.length).toBe(1);
  });

  it('blocks walking into the sea and off the map', () => {
    const tiles = [tile(0, 'Grassland'), tile(58, 'Sea')];
    const sea = seaParcelIds(tiles);
    expect(sea.has(58)).toBeTrue();
    // parcel 0 interior
    expect(isWalkable(2, 2, sea)).toBeTrue();
    // parcel 58 (col 8, row 5) interior: blocks u 40-45, v 25-30
    expect(isWalkable(42 * BLOCK_WORLD_SIZE, 27 * BLOCK_WORLD_SIZE, sea)).toBeFalse();
    // off-map
    expect(isWalkable(-1, 5, sea)).toBeFalse();
    expect(isWalkable(WORLD_WIDTH + 1, 5, sea)).toBeFalse();
  });

  it('spawns at the map center facing the buildings', () => {
    const spawn = spawnPoint([tile(16, 'Housing', {id: 20})]);
    expect(spawn.x).toBe((GRID_COLS / 2) * BLOCK_WORLD_SIZE);
    expect(spawn.z).toBe((GRID_ROWS / 2) * BLOCK_WORLD_SIZE);
    // building center (128, 28) is up-right of spawn (100, 80): yaw looks +X/−Z
    expect(Math.sin(spawn.yaw)).toBeGreaterThan(0);
    expect(Math.cos(spawn.yaw)).toBeLessThan(0);
  });

  it('emits one terrain block per grid block', () => {
    const tiles = Array.from({length: 80}, (_, id) => tile(id, 'Grassland'));
    expect(terrainBlocks(tiles).length).toBe(GRID_COLS * GRID_ROWS);
  });
});
