import {computed, inject, Injectable} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {Tile} from '../dtos/tile';
import {GameStore} from '../core/state/game.store';
import {BLOCKS_PER_PARCEL, PARCEL_COLS, PARCEL_ROWS} from '../iso/iso-projection';
import {
  CATEGORY_CITY_HIGHLIGHT,
  CATEGORY_COMMERCIAL,
  CATEGORY_HOUSING,
  CATEGORY_PUBLIC_FACILITY,
} from '../constants/constants';

/**
 * Automatic streets, derived purely from placed buildings and rendered by
 * BOTH the isometric and the first-person view.
 *
 * Roads live on the parcel-boundary lattice: corners of the 10×8 parcel grid
 * are nodes, parcel edges are potential street pieces (map-border edges are
 * excluded). Generation has three steps:
 *  1. Adjacent road-relevant buildings get a street on their shared boundary
 *     (buildings face it from both sides).
 *  2. The resulting clusters are joined into ONE network: repeatedly connect
 *     a disconnected group to its nearest neighbour group via shortest path
 *     over the lattice, where existing roads cost 0 and new pieces cost 1 —
 *     so connections reuse streets already built.
 *  3. Every building is guaranteed frontage: if a connecting path only grazes
 *     a building's lot corner, one street piece is added along its own lot.
 *
 * A single road-relevant building on an otherwise empty map gets no roads
 * (there is nothing to connect it to).
 */

const ROAD_CATEGORIES = new Set<string>([
  CATEGORY_HOUSING,
  CATEGORY_COMMERCIAL,
  CATEGORY_PUBLIC_FACILITY,
  CATEGORY_CITY_HIGHLIGHT,
]);

export interface RoadSegment {
  id: string;
  /** road strip in block coordinates (1 block wide, one parcel edge long) */
  u0: number;
  v0: number;
  w: number;
  d: number;
  /** the axis the road runs along (center-line direction) */
  axis: 'u' | 'v';
}

export function isRoadRelevant(tile: Tile): boolean {
  return !!tile.building && ROAD_CATEGORIES.has(tile.building.category);
}

// ---------------------------------------------------------------- lattice

/**
 * Functions, not constants: PARCEL_COLS/PARCEL_ROWS are repointed at runtime
 * by `configureGrid()` (real backend maps are 24×18 up to ~40×30, not the
 * 10×8 fixture default) — a `const` computed once at module-eval time would
 * freeze the lattice at the 11×9 default forever. See iso-projection.ts.
 */
const cornerCols = () => PARCEL_COLS + 1;
const cornerRows = () => PARCEL_ROWS + 1;

/** 'v': vertical edge between corners (cx,cy)-(cx,cy+1); 'h': (cx,cy)-(cx+1,cy) */
export interface LatticeEdge {
  o: 'h' | 'v';
  cx: number;
  cy: number;
}

const edgeKey = (e: LatticeEdge) => `${e.o}${e.cx},${e.cy}`;
const cornerId = (cx: number, cy: number) => cy * cornerCols() + cx;

function edgeCorners(e: LatticeEdge): [number, number] {
  return e.o === 'v'
    ? [cornerId(e.cx, e.cy), cornerId(e.cx, e.cy + 1)]
    : [cornerId(e.cx, e.cy), cornerId(e.cx + 1, e.cy)];
}

/** roads only on interior boundaries, never along the map border */
function isInterior(e: LatticeEdge): boolean {
  return e.o === 'v'
    ? e.cx >= 1 && e.cx <= PARCEL_COLS - 1 && e.cy >= 0 && e.cy <= PARCEL_ROWS - 1
    : e.cy >= 1 && e.cy <= PARCEL_ROWS - 1 && e.cx >= 0 && e.cx <= PARCEL_COLS - 1;
}

export function parcelInteriorEdges(parcelId: number): LatticeEdge[] {
  const col = parcelId % PARCEL_COLS;
  const row = Math.floor(parcelId / PARCEL_COLS);
  const edges: LatticeEdge[] = [
    {o: 'v', cx: col, cy: row},
    {o: 'v', cx: col + 1, cy: row},
    {o: 'h', cx: col, cy: row},
    {o: 'h', cx: col, cy: row + 1},
  ];
  return edges.filter(isInterior);
}

/** all interior lattice edges incident to a corner */
function incidentEdges(corner: number): LatticeEdge[] {
  const cx = corner % cornerCols();
  const cy = Math.floor(corner / cornerCols());
  const candidates: LatticeEdge[] = [
    {o: 'v', cx, cy},
    {o: 'v', cx, cy: cy - 1},
    {o: 'h', cx, cy},
    {o: 'h', cx: cx - 1, cy},
  ];
  return candidates.filter(e => e.cx >= 0 && e.cy >= 0 && isInterior(e));
}

function edgeToSegment(e: LatticeEdge): RoadSegment {
  return e.o === 'v'
    ? {
      id: `road-v-${e.cx}-${e.cy}`,
      u0: e.cx * BLOCKS_PER_PARCEL - 0.5,
      v0: e.cy * BLOCKS_PER_PARCEL,
      w: 1,
      d: BLOCKS_PER_PARCEL,
      axis: 'v',
    }
    : {
      id: `road-h-${e.cx}-${e.cy}`,
      u0: e.cx * BLOCKS_PER_PARCEL,
      v0: e.cy * BLOCKS_PER_PARCEL - 0.5,
      w: BLOCKS_PER_PARCEL,
      d: 1,
      axis: 'u',
    };
}

// ------------------------------------------------------------- derivation

class UnionFind {
  private parent: number[];

  constructor(n: number) {
    this.parent = Array.from({length: n}, (_, i) => i);
  }

  find(i: number): number {
    while (this.parent[i] !== i) {
      this.parent[i] = this.parent[this.parent[i]];
      i = this.parent[i];
    }
    return i;
  }

  union(a: number, b: number) {
    this.parent[this.find(a)] = this.find(b);
  }
}

export function deriveRoadSegments(tiles: Tile[]): RoadSegment[] {
  const relevant = tiles.filter(isRoadRelevant).map(tile => tile.id).sort((a, b) => a - b);
  const roads = new Map<string, LatticeEdge>();

  // 1. streets between adjacent buildings, on their shared boundary
  const relevantSet = new Set(relevant);
  for (const id of relevant) {
    const col = id % PARCEL_COLS;
    const row = Math.floor(id / PARCEL_COLS);
    if (col < PARCEL_COLS - 1 && relevantSet.has(id + 1)) {
      const e: LatticeEdge = {o: 'v', cx: col + 1, cy: row};
      roads.set(edgeKey(e), e);
    }
    if (row < PARCEL_ROWS - 1 && relevantSet.has(id + PARCEL_COLS)) {
      const e: LatticeEdge = {o: 'h', cx: col, cy: row + 1};
      roads.set(edgeKey(e), e);
    }
  }

  // 2. join all clusters into one network
  if (relevant.length >= 2) {
    connectNetwork(relevant, roads);
  }

  // 3. every building gets street frontage along its own lot
  ensureFrontage(relevant, roads);

  return [...roads.values()]
    .sort((a, b) => edgeKey(a).localeCompare(edgeKey(b)))
    .map(edgeToSegment);
}

/** buildings grouped by road-connectivity (frontage edges share a corner component) */
function computeGroups(buildings: number[], roads: Map<string, LatticeEdge>): number[][] {
  const corners = new UnionFind(cornerCols() * cornerRows());
  for (const e of roads.values()) {
    const [a, b] = edgeCorners(e);
    corners.union(a, b);
  }
  const repToBuilding = new Map<number, number>();
  const uf = new UnionFind(buildings.length);
  buildings.forEach((id, i) => {
    for (const e of parcelInteriorEdges(id)) {
      if (!roads.has(edgeKey(e))) {
        continue;
      }
      const rep = corners.find(edgeCorners(e)[0]);
      if (repToBuilding.has(rep)) {
        uf.union(i, repToBuilding.get(rep)!);
      } else {
        repToBuilding.set(rep, i);
      }
    }
  });
  const byRoot = new Map<number, number[]>();
  buildings.forEach((id, i) => {
    const root = uf.find(i);
    byRoot.set(root, [...(byRoot.get(root) ?? []), id]);
  });
  return [...byRoot.values()];
}

/**
 * Corners where a connecting path may start/end for this group. A group with
 * streets exposes ONLY its road-connected corners (a path sprouting from a
 * bare lot corner would hang disconnected next to the street); a frontage-less
 * singleton exposes its lot corners, and the frontage pass anchors the stub.
 */
function groupCorners(group: number[], roads: Map<string, LatticeEdge>): Set<number> {
  const cornerUf = new UnionFind(cornerCols() * cornerRows());
  for (const e of roads.values()) {
    const [a, b] = edgeCorners(e);
    cornerUf.union(a, b);
  }
  const reps = new Set<number>();
  const lotCorners = new Set<number>();
  for (const id of group) {
    for (const e of parcelInteriorEdges(id)) {
      const [a, b] = edgeCorners(e);
      lotCorners.add(a).add(b);
      if (roads.has(edgeKey(e))) {
        reps.add(cornerUf.find(a));
      }
    }
  }
  if (reps.size === 0) {
    return lotCorners;
  }
  const result = new Set<number>();
  for (let c = 0; c < cornerCols() * cornerRows(); c++) {
    if (reps.has(cornerUf.find(c))) {
      result.add(c);
    }
  }
  return result;
}

function connectNetwork(buildings: number[], roads: Map<string, LatticeEdge>) {
  for (let guard = 0; guard < buildings.length + 1; guard++) {
    const groups = computeGroups(buildings, roads);
    if (groups.length <= 1) {
      return;
    }
    const sources = groupCorners(groups[0], roads);
    const targets = new Set<number>();
    for (let g = 1; g < groups.length; g++) {
      for (const c of groupCorners(groups[g], roads)) {
        targets.add(c);
      }
    }
    const path = shortestPath(sources, targets, roads);
    if (!path) {
      return; // no route — cannot happen on a connected grid
    }
    if (path.length === 0) {
      // the groups already touch via a lot corner and only lack frontage;
      // grant frontage so they merge, or stop if nothing can be added
      const before = roads.size;
      ensureFrontage(buildings, roads);
      if (roads.size === before) {
        return;
      }
      continue;
    }
    for (const e of path) {
      roads.set(edgeKey(e), e);
    }
  }
}

/**
 * 0-1 BFS over the corner lattice: existing roads cost 0 (reused), new
 * street pieces cost 1. Returns the new edges of the cheapest source→target
 * path.
 */
function shortestPath(sources: Set<number>, targets: Set<number>,
                      roads: Map<string, LatticeEdge>): LatticeEdge[] | null {
  const n = cornerCols() * cornerRows();
  const dist = new Array<number>(n).fill(Infinity);
  const via = new Array<{from: number; edge: LatticeEdge} | null>(n).fill(null);
  const deque: number[] = [];
  for (const s of [...sources].sort((a, b) => a - b)) {
    dist[s] = 0;
    deque.push(s);
  }
  while (deque.length > 0) {
    const corner = deque.shift()!;
    if (targets.has(corner) && !sources.has(corner)) {
      const path: LatticeEdge[] = [];
      let cursor = corner;
      while (via[cursor]) {
        const step = via[cursor]!;
        if (!roads.has(edgeKey(step.edge))) {
          path.push(step.edge);
        }
        cursor = step.from;
      }
      return path;
    }
    for (const e of incidentEdges(corner)) {
      const [a, b] = edgeCorners(e);
      const next = a === corner ? b : a;
      const cost = roads.has(edgeKey(e)) ? 0 : 1;
      if (dist[corner] + cost < dist[next]) {
        dist[next] = dist[corner] + cost;
        via[next] = {from: corner, edge: e};
        if (cost === 0) {
          deque.unshift(next);
        } else {
          deque.push(next);
        }
      }
    }
  }
  return null;
}

/** a building whose lot only touches a road at a corner gets a frontage piece */
function ensureFrontage(buildings: number[], roads: Map<string, LatticeEdge>) {
  if (roads.size === 0) {
    return;
  }
  const roadCorners = new Set<number>();
  for (const e of roads.values()) {
    const [a, b] = edgeCorners(e);
    roadCorners.add(a).add(b);
  }
  for (const id of buildings) {
    const edges = parcelInteriorEdges(id);
    if (edges.some(e => roads.has(edgeKey(e)))) {
      continue;
    }
    const frontage = edges.find(e => edgeCorners(e).some(c => roadCorners.has(c)));
    if (frontage) {
      roads.set(edgeKey(frontage), frontage);
      const [a, b] = edgeCorners(frontage);
      roadCorners.add(a).add(b);
    }
  }
}

// -------------------------------------------------------- road furnishing

/** an axis-aligned ground strip in block coordinates (sidewalks, footpaths) */
export interface GroundRect {
  id: string;
  u0: number;
  v0: number;
  w: number;
  d: number;
}

const SIDEWALK_WIDTH = 0.3;
const FOOTPATH_WIDTH = 0.6;

/** two concrete strips flanking a street segment */
export function sidewalkRects(seg: RoadSegment): GroundRect[] {
  if (seg.axis === 'v') {
    return [
      {id: `${seg.id}-sw-w`, u0: seg.u0 - SIDEWALK_WIDTH, v0: seg.v0, w: SIDEWALK_WIDTH, d: seg.d},
      {id: `${seg.id}-sw-e`, u0: seg.u0 + seg.w, v0: seg.v0, w: SIDEWALK_WIDTH, d: seg.d},
    ];
  }
  return [
    {id: `${seg.id}-sw-n`, u0: seg.u0, v0: seg.v0 - SIDEWALK_WIDTH, w: seg.w, d: SIDEWALK_WIDTH},
    {id: `${seg.id}-sw-s`, u0: seg.u0, v0: seg.v0 + seg.d, w: seg.w, d: SIDEWALK_WIDTH},
  ];
}

export type FrontageSide = 'N' | 'S' | 'E' | 'W';

/** which side of its parcel a building's street runs along (first frontage) */
export function frontageSideFor(parcelId: number, segmentIds: Set<string>): FrontageSide | null {
  const col = parcelId % PARCEL_COLS;
  const row = Math.floor(parcelId / PARCEL_COLS);
  for (const e of parcelInteriorEdges(parcelId)) {
    if (!segmentIds.has(`road-${e.o}-${e.cx}-${e.cy}`)) {
      continue;
    }
    if (e.o === 'v') {
      return e.cx === col ? 'W' : 'E';
    }
    return e.cy === row ? 'N' : 'S';
  }
  return null;
}

/**
 * A walkway from each connected building's facade to its street, crossing
 * the sidewalk like a driveway — the "buildings face their road" cue that
 * works for fixed-angle stamp art. Buildings that already abut their street
 * get none.
 */
export function deriveFootpaths(tiles: Tile[], segments: RoadSegment[],
                                footprintOf: (tile: Tile) => { u: number; v: number; w: number; d: number } | null): GroundRect[] {
  const ids = new Set(segments.map(seg => seg.id));
  const paths: GroundRect[] = [];
  for (const tile of tiles) {
    if (!isRoadRelevant(tile)) {
      continue;
    }
    const side = frontageSideFor(tile.id, ids);
    const fp = footprintOf(tile);
    if (!side || !fp) {
      continue;
    }
    const pu = (tile.id % PARCEL_COLS) * BLOCKS_PER_PARCEL;
    const pv = Math.floor(tile.id / PARCEL_COLS) * BLOCKS_PER_PARCEL;
    const roadInner = 0.5; // the street strip reaches half a block into the parcel
    let rect: GroundRect | null = null;
    if (side === 'E') {
      const from = fp.u + fp.w;
      rect = {id: `path-${tile.id}`, u0: from, v0: fp.v + fp.d / 2 - FOOTPATH_WIDTH / 2, w: pu + BLOCKS_PER_PARCEL - roadInner - from, d: FOOTPATH_WIDTH};
    } else if (side === 'W') {
      rect = {id: `path-${tile.id}`, u0: pu + roadInner, v0: fp.v + fp.d / 2 - FOOTPATH_WIDTH / 2, w: fp.u - (pu + roadInner), d: FOOTPATH_WIDTH};
    } else if (side === 'S') {
      const from = fp.v + fp.d;
      rect = {id: `path-${tile.id}`, u0: fp.u + fp.w / 2 - FOOTPATH_WIDTH / 2, v0: from, w: FOOTPATH_WIDTH, d: pv + BLOCKS_PER_PARCEL - roadInner - from};
    } else {
      rect = {id: `path-${tile.id}`, u0: fp.u + fp.w / 2 - FOOTPATH_WIDTH / 2, v0: pv + roadInner, w: FOOTPATH_WIDTH, d: fp.v - (pv + roadInner)};
    }
    if (rect && rect.w > 0.05 && rect.d > 0.05) {
      paths.push(rect);
    }
  }
  return paths;
}

@Injectable({
  providedIn: 'root'
})
export class RoadNetworkService {

  private gameStore = inject(GameStore);

  private gameDTO = toSignal(this.gameStore.gameDTO$, {initialValue: null});

  readonly segments = computed(() => deriveRoadSegments(this.gameDTO()?.tiles ?? []));
}
