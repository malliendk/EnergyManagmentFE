import {computed, Injectable, signal} from '@angular/core';
import {WORLD_HEIGHT, WORLD_WIDTH} from '../../iso/iso-projection';

/**
 * `CameraStore` — Phase F2 (FRONTEND_ARCHITECTURE.md §4): pan/zoom state for
 * the isometric map viewport, extracted from `iso-map.component` so it's a
 * single source of truth shared by the map, the minimap, and (eventually)
 * "pan camera to this building" deep-links from the town-hall buildings
 * registry (§10.3). All state is in SVG viewBox pixel units, matching the
 * map's existing `viewBox="x y w h"` rendering.
 *
 * Bounds (`boundsW`/`boundsH`) are repointed via `configureForMap()` once per
 * loaded game, after `GameStore.applyRaw()` has already called
 * `configureGrid()` — so this always clamps against the *real* map's extent
 * (24×18 up to ~40×30 parcels), not the 10×8 fixture default.
 */
@Injectable({providedIn: 'root'})
export class CameraStore {

  private readonly _boundsW = signal(WORLD_WIDTH);
  private readonly _boundsH = signal(WORLD_HEIGHT);

  private readonly _viewX = signal(0);
  private readonly _viewY = signal(0);
  private readonly _viewW = signal(WORLD_WIDTH);
  private readonly _viewH = signal(WORLD_HEIGHT);

  readonly viewX = this._viewX.asReadonly();
  readonly viewY = this._viewY.asReadonly();
  readonly viewW = this._viewW.asReadonly();
  readonly viewH = this._viewH.asReadonly();
  readonly boundsW = this._boundsW.asReadonly();
  readonly boundsH = this._boundsH.asReadonly();

  readonly viewBox = computed(() => `${this._viewX()} ${this._viewY()} ${this._viewW()} ${this._viewH()}`);

  /** Fraction of the map currently visible on each axis — feeds the minimap's viewport rectangle. */
  readonly minimapRect = computed(() => ({
    x: this._viewX() / this._boundsW(),
    y: this._viewY() / this._boundsH(),
    w: this._viewW() / this._boundsW(),
    h: this._viewH() / this._boundsH(),
  }));

  private lastGridSignature = '';

  /**
   * Repoints camera bounds to the currently-configured grid
   * (`iso-projection`'s live `WORLD_WIDTH`/`WORLD_HEIGHT`) and fits the
   * viewport to the whole map. Idempotent per grid size — safe to call on
   * every `gameDTO` tick; it only actually resets the camera the first time
   * a given map size is seen (e.g. right after load), never fighting the
   * player's own pan/zoom on subsequent ticks of the same game.
   */
  configureForMap(): void {
    const signature = `${WORLD_WIDTH}x${WORLD_HEIGHT}`;
    if (signature === this.lastGridSignature) {
      return;
    }
    this.lastGridSignature = signature;
    this._boundsW.set(WORLD_WIDTH);
    this._boundsH.set(WORLD_HEIGHT);
    this.fitToMap();
  }

  /** Frames the entire map — the old "reset zoom" behavior, now bounds-aware. */
  fitToMap(): void {
    this._viewW.set(this._boundsW());
    this._viewH.set(this._boundsH());
    this._viewX.set(0);
    this._viewY.set(0);
  }

  /** Pans by a delta already expressed in viewBox units (i.e. pre-scaled by the caller). */
  panByViewUnits(dx: number, dy: number): void {
    this._viewX.set(this._viewX() + dx);
    this._viewY.set(this._viewY() + dy);
    this.clamp();
  }

  /** Pans by client-pixel deltas, given the on-screen SVG rect they were measured against. */
  panByClientDelta(dx: number, dy: number, rectWidth: number, rectHeight: number): void {
    if (rectWidth <= 0 || rectHeight <= 0) {
      return;
    }
    this.panByViewUnits(-dx * (this._viewW() / rectWidth), -dy * (this._viewH() / rectHeight));
  }

  /** Keyboard nudge — a fixed fraction of the current viewport per key press, so it scales with zoom. */
  panByKeys(dirU: number, dirV: number): void {
    const step = 0.12;
    this.panByViewUnits(dirU * this._viewW() * step, dirV * this._viewH() * step);
  }

  /** Zooms by `factor` (>1 zooms out, <1 zooms in), anchored at a fractional point [0..1] of the viewport. */
  zoomBy(factor: number, anchorFracX: number = 0.5, anchorFracY: number = 0.5): void {
    const bw = this._boundsW();
    const minW = bw / 10;
    const maxW = bw * 1.2;
    const newW = Math.min(Math.max(this._viewW() * factor, minW), maxW);
    const scale = newW / this._viewW();
    const newH = this._viewH() * scale;
    this._viewX.set(this._viewX() + anchorFracX * this._viewW() * (1 - scale));
    this._viewY.set(this._viewY() + anchorFracY * this._viewH() * (1 - scale));
    this._viewW.set(newW);
    this._viewH.set(newH);
    this.clamp();
  }

  /** Zooms in/out by a fixed step, anchored at the viewport center (toolbar +/- buttons). */
  zoomStep(factor: number): void {
    this.zoomBy(factor, 0.5, 0.5);
  }

  /** Recenters the camera on a specific parcel at the current zoom level — "pan camera to this building". */
  centerOnBlock(u: number, v: number, project: (u: number, v: number) => {x: number; y: number}): void {
    const p = project(u, v);
    this._viewX.set(p.x - this._viewW() / 2);
    this._viewY.set(p.y - this._viewH() / 2);
    this.clamp();
  }

  /** Jumps the camera so the given fractional point of the map (0..1, 0..1) is centered — minimap click. */
  jumpToFraction(fracX: number, fracY: number): void {
    this._viewX.set(fracX * this._boundsW() - this._viewW() / 2);
    this._viewY.set(fracY * this._boundsH() - this._viewH() / 2);
    this.clamp();
  }

  private clamp(): void {
    const bw = this._boundsW();
    const bh = this._boundsH();
    const w = this._viewW();
    const h = this._viewH();
    const marginX = w * 0.25;
    const marginY = h * 0.25;
    this._viewX.set(w >= bw
      ? (bw - w) / 2
      : Math.min(Math.max(this._viewX(), -marginX), bw - w + marginX));
    this._viewY.set(h >= bh
      ? (bh - h) / 2
      : Math.min(Math.max(this._viewY(), -marginY), bh - h + marginY));
  }
}
