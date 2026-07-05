import {computed, inject, Injectable} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {GameDTOService} from './game-dto.service';
import {
  BLOCKS_PER_PARCEL,
  PARCEL_COLS,
  PARCEL_ROWS,
  parcelOrigin,
  project,
} from '../iso/iso-projection';

/**
 * Derives the power-cable overlay from Tile.hasPowerLine state.
 *
 * The network is pure data → geometry: every powered parcel gets one pole
 * (a grounded part, depth-sorted into the map's sprite stack), and every pair
 * of orthogonally adjacent powered parcels gets one overhead cable span (drawn
 * in a top layer above all buildings). Both are computed() signals off the
 * gameDTO stream, so cables appear/disappear as the network changes — nothing
 * is hand-placed.
 *
 * All geometry uses the shared projection helper (iso-projection.ts).
 */

export const POLE_HEIGHT = 36;
export const CABLE_SAG = 9;

export interface PowerPole {
  id: string;
  tileId: number;
  /** pole base in world px */
  x: number;
  y: number;
  /** painter's-order key, same scale as iso-projection.depthKey */
  depth: number;
}

export interface CableSegment {
  id: string;
  /** SVG path: quadratic Bézier with catenary-like sag between pole tops */
  path: string;
}

/** Pole base: the parcel's center block corner. */
function poleBase(tileId: number): { u: number; v: number } {
  const {u, v} = parcelOrigin(tileId);
  const half = BLOCKS_PER_PARCEL / 2;
  return {u: u + half, v: v + half};
}

export function derivePoles(poweredTileIds: number[]): PowerPole[] {
  return poweredTileIds.map(tileId => {
    const {u, v} = poleBase(tileId);
    const base = project(u, v);
    return {
      id: `pole-${tileId}`,
      tileId,
      x: base.x,
      y: base.y,
      depth: (u + v) * 1000 + u,
    };
  });
}

export function cablePath(a: {x: number; y: number}, b: {x: number; y: number}, sag: number = CABLE_SAG): string {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2 + sag;
  return `M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`;
}

export function deriveCables(poweredTileIds: number[]): CableSegment[] {
  const powered = new Set(poweredTileIds);
  const segments: CableSegment[] = [];
  const poleTop = (tileId: number) => {
    const {u, v} = poleBase(tileId);
    const base = project(u, v);
    return {x: base.x, y: base.y - POLE_HEIGHT};
  };
  for (const id of [...powered].sort((a, b) => a - b)) {
    const col = id % PARCEL_COLS;
    const row = Math.floor(id / PARCEL_COLS);
    // right neighbour (same row) and down neighbour — each adjacent pair once
    if (col < PARCEL_COLS - 1 && powered.has(id + 1)) {
      segments.push({id: `cable-${id}-${id + 1}`, path: cablePath(poleTop(id), poleTop(id + 1))});
    }
    if (row < PARCEL_ROWS - 1 && powered.has(id + PARCEL_COLS)) {
      segments.push({id: `cable-${id}-${id + PARCEL_COLS}`, path: cablePath(poleTop(id), poleTop(id + PARCEL_COLS))});
    }
  }
  return segments;
}

@Injectable({
  providedIn: 'root'
})
export class PowerNetworkService {

  private gameDTOService = inject(GameDTOService);

  private gameDTO = toSignal(this.gameDTOService.gameDTO$, {initialValue: null});

  readonly poweredTileIds = computed(() =>
    (this.gameDTO()?.tiles ?? [])
      .filter(tile => tile.hasPowerLine)
      .map(tile => tile.id));

  readonly poles = computed(() => derivePoles(this.poweredTileIds()));

  readonly cables = computed(() => deriveCables(this.poweredTileIds()));
}
