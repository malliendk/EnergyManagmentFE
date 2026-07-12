import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  OnDestroy,
  OnInit,
  ViewChild,
} from '@angular/core';
import {NgClass} from '@angular/common';
import {Subscription} from 'rxjs';
import {GameDTO} from '../dtos/gameDTO';
import {BuildingDTO} from '../dtos/buildingDTO';
import {GameStore} from '../core/state/game.store';
import {CameraStore} from '../core/state/camera.store';
import {TileService} from '../services/tile.service';
import {PlacementService} from '../services/placement.service';
import {PowerNetworkService, PowerPole} from '../services/power-network.service';
import {
  RoadNetworkService,
  RoadSegment,
  deriveFootpaths,
  sidewalkRects,
} from '../services/road-network.service';
import {toSignal} from '@angular/core/rxjs-interop';
import {
  BLOCKS_PER_PARCEL,
  GRID_COLS,
  GRID_ROWS,
  BlockWindow,
  diamondPoints,
  depthKey,
  footprintAnchor,
  parcelAt,
  parcelOrigin,
  project,
  stampBox,
  unproject,
  visibleBlockWindow,
  windowIntersects,
} from './iso-projection';
import {mapDefFor} from './building-catalog';
import {blockShade} from './zone-shades';
import {ZONE_SHADES, DEFAULT_ZONE} from './zone-shades';
import {tileShadeKey} from '../dtos/tile';

interface TerrainBlock {
  key: string;
  points: string;
  fill: string;
}

interface ParcelShape {
  id: number;
  points: string;
}

interface SpritePolygon {
  points: string;
  fill: string;
}

interface Sprite {
  tileId: number;
  depth: number;
  name: string;
  shadow: string;
  href?: string;
  box?: { x: number; y: number; width: number; height: number };
  polys?: SpritePolygon[];
}

/** One entry of the depth-sorted per-tile stack: a building or a pole base. */
type RenderItem =
  | { kind: 'building'; key: string; depth: number; sprite: Sprite }
  | { kind: 'pole'; key: string; depth: number; pole: PowerPole };

interface Ghost {
  points: string;
  valid: boolean;
  href?: string;
  box?: { x: number; y: number; width: number; height: number };
}

interface MinimapParcel {
  id: number;
  x: number;
  y: number;
  fill: string;
}

const BOX_ROOF = '#e7e1d3';
const BOX_LEFT = '#cfc8b8';
const BOX_RIGHT = '#b3ab9a';
const SKIRT_DEPTH = 28;

/** Cull-window grid snap, in blocks — see `cullWindow` below. */
const CULL_SNAP = 4;
/** Extra blocks of slack kept beyond the viewport before culling, in the raw (pre-snap) window. */
const CULL_MARGIN = 4;

@Component({
  selector: 'app-iso-map',
  standalone: true,
  imports: [NgClass],
  templateUrl: './iso-map.component.html',
  styleUrl: './iso-map.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IsoMapComponent implements OnInit, OnDestroy {

  @ViewChild('mapSvg', {static: true}) mapSvg!: ElementRef<SVGSVGElement>;

  readonly power = inject(PowerNetworkService);
  private readonly roadNetwork = inject(RoadNetworkService);
  readonly camera = inject(CameraStore);

  private readonly gameDTOSignal = toSignal(inject(GameStore).gameDTO$, {initialValue: null});
  private readonly armedBuildingSignal = toSignal(inject(PlacementService).armed$, {initialValue: undefined});

  /**
   * Phase F2 (FRONTEND_ARCHITECTURE.md §4): the visible block-space window,
   * derived from camera state and snapped to a coarse grid so panning by a
   * few pixels doesn't retrigger the (comparatively) expensive terrain/sprite
   * rebuilds below — only crossing a `CULL_SNAP`-block boundary does. Every
   * render collection in this component filters through this window before
   * emitting SVG, which is what keeps pan/zoom cheap on large maps (up to
   * ~40×30 parcels) regardless of total map size.
   */
  readonly cullWindow = computed<BlockWindow>(() => {
    const raw = visibleBlockWindow(
      this.camera.viewX(), this.camera.viewY(), this.camera.viewW(), this.camera.viewH(), CULL_MARGIN);
    return {
      u0: Math.max(0, Math.floor(raw.u0 / CULL_SNAP) * CULL_SNAP),
      v0: Math.max(0, Math.floor(raw.v0 / CULL_SNAP) * CULL_SNAP),
      u1: Math.min(GRID_COLS, Math.ceil(raw.u1 / CULL_SNAP) * CULL_SNAP),
      v1: Math.min(GRID_ROWS, Math.ceil(raw.v1 / CULL_SNAP) * CULL_SNAP),
    };
  }, {equal: (a, b) => a.u0 === b.u0 && a.v0 === b.v0 && a.u1 === b.u1 && a.v1 === b.v1});

  /** street strips + dashed center lines, derived live from placed buildings, culled to the viewport */
  readonly roadShapes = computed(() => {
    const window = this.cullWindow();
    return this.roadNetwork.segments()
      .filter(seg => windowIntersects(window, seg.u0, seg.v0, seg.w, seg.d))
      .map(seg => ({
        id: seg.id,
        points: diamondPoints(seg.u0, seg.v0, seg.w, seg.d),
        line: this.roadCenterLine(seg),
      }));
  });

  /** concrete sidewalks flanking every street, culled to the viewport */
  readonly sidewalkShapes = computed(() => {
    const window = this.cullWindow();
    return this.roadNetwork.segments()
      .flatMap(sidewalkRects)
      .filter(rect => windowIntersects(window, rect.u0, rect.v0, rect.w, rect.d))
      .map(rect => ({id: rect.id, points: diamondPoints(rect.u0, rect.v0, rect.w, rect.d)}));
  });

  /** walkways from connected buildings to their street, culled to the viewport */
  readonly footpathShapes = computed(() => {
    const window = this.cullWindow();
    return deriveFootpaths(
      this.gameDTOSignal()?.tiles ?? [],
      this.roadNetwork.segments(),
      tile => {
        if (!tile.building) {
          return null;
        }
        const def = mapDefFor(tile.building.id, tile.building.category);
        const anchor = footprintAnchor(tile.id, def.w, def.d);
        return {u: anchor.u, v: anchor.v, w: def.w, d: def.d};
      },
    )
      .filter(rect => windowIntersects(window, rect.u0, rect.v0, rect.w, rect.d))
      .map(rect => ({id: rect.id, points: diamondPoints(rect.u0, rect.v0, rect.w, rect.d)}));
  });

  /** Terrain blocks + parcel outlines, windowed and internally memoized by (window, tile shading). */
  private terrainCache: {signature: string; blocks: TerrainBlock[]; parcels: ParcelShape[]} =
    {signature: '', blocks: [], parcels: []};

  private readonly terrainData = computed(() => {
    const tiles = this.gameDTOSignal()?.tiles ?? [];
    const window = this.cullWindow();
    const visible = tiles.filter(tile => {
      const {u, v} = parcelOrigin(tile.id);
      return windowIntersects(window, u, v, BLOCKS_PER_PARCEL, BLOCKS_PER_PARCEL);
    });
    const signature = `${window.u0},${window.v0},${window.u1},${window.v1}|`
      + visible.map(tile => `${tile.id}:${tileShadeKey(tile)}`).join('|');
    if (signature === this.terrainCache.signature) {
      return this.terrainCache;
    }
    const blocks: TerrainBlock[] = [];
    const parcels: ParcelShape[] = [];
    for (const tile of visible) {
      const {u, v} = parcelOrigin(tile.id);
      for (let du = 0; du < BLOCKS_PER_PARCEL; du++) {
        for (let dv = 0; dv < BLOCKS_PER_PARCEL; dv++) {
          const bu = u + du;
          const bv = v + dv;
          blocks.push({
            key: `${bu},${bv}`,
            points: diamondPoints(bu, bv, 1, 1),
            fill: blockShade(tile, bu, bv),
          });
        }
      }
      parcels.push({id: tile.id, points: this.parcelDiamond(tile.id)});
    }
    this.terrainCache = {signature, blocks, parcels};
    return this.terrainCache;
  });

  readonly terrainBlocks = computed(() => this.terrainData().blocks);
  readonly parcelShapes = computed(() => this.terrainData().parcels);

  /** Building sprites, windowed to the viewport. */
  readonly buildingSprites = computed<Sprite[]>(() => {
    const tiles = this.gameDTOSignal()?.tiles ?? [];
    const window = this.cullWindow();
    const sprites: Sprite[] = [];
    for (const tile of tiles) {
      if (!tile.building) {
        continue;
      }
      const def = mapDefFor(tile.building.id, tile.building.category);
      const anchor = footprintAnchor(tile.id, def.w, def.d);
      if (!windowIntersects(window, anchor.u, anchor.v, def.w, def.d)) {
        continue;
      }
      const sprite: Sprite = {
        tileId: tile.id,
        depth: depthKey(anchor.u, anchor.v, def.w, def.d),
        name: tile.building.name,
        shadow: diamondPoints(anchor.u, anchor.v, def.w, def.d),
      };
      if (def.stamp) {
        sprite.href = def.stamp.url;
        sprite.box = stampBox(anchor.u, anchor.v, def.w, def.d, def.stamp);
      } else {
        sprite.polys = this.buildBoxPolygons(anchor.u, anchor.v, def.w, def.d,
          def.boxHeight ?? 30, tile.building.color);
      }
      sprites.push(sprite);
    }
    sprites.sort((a, b) => a.depth - b.depth);
    return sprites;
  });

  /** Power poles, windowed to the viewport (their parcel footprint is treated as 1×1 blocks at the tile origin). */
  private readonly visiblePoles = computed(() => {
    const window = this.cullWindow();
    return this.power.poles().filter(pole => {
      const {u, v} = parcelOrigin(pole.tileId);
      return windowIntersects(window, u, v, BLOCKS_PER_PARCEL, BLOCKS_PER_PARCEL);
    });
  });

  readonly renderItems = computed<RenderItem[]>(() => {
    const items: RenderItem[] = [
      ...this.buildingSprites().map(sprite => ({
        kind: 'building' as const,
        key: `building-${sprite.tileId}`,
        depth: sprite.depth,
        sprite,
      })),
      ...this.visiblePoles().map(pole => ({
        kind: 'pole' as const,
        key: pole.id,
        depth: pole.depth,
        pole,
      })),
    ];
    return items.sort((a, b) => a.depth - b.depth);
  });

  private readonly validParcelIdsSignal = computed<Set<number>>(() => {
    const armed = this.armedBuildingSignal();
    const dto = this.gameDTOSignal();
    if (!armed || !dto) {
      return new Set<number>();
    }
    return this.placementService.validParcelIds(armed, dto);
  });

  /** Dimmed overlay over unplaceable parcels while armed, windowed to the viewport. */
  readonly invalidShapes = computed<ParcelShape[]>(() => {
    const armed = this.armedBuildingSignal();
    const dto = this.gameDTOSignal();
    if (!armed || !dto) {
      return [];
    }
    const valid = this.validParcelIdsSignal();
    const window = this.cullWindow();
    return dto.tiles
      .filter(tile => {
        if (valid.has(tile.id)) {
          return false;
        }
        const {u, v} = parcelOrigin(tile.id);
        return windowIntersects(window, u, v, BLOCKS_PER_PARCEL, BLOCKS_PER_PARCEL);
      })
      .map(tile => ({id: tile.id, points: this.parcelDiamond(tile.id)}));
  });

  /** One coarse tile per parcel, whole-map (never culled — this is the overview), for the minimap. */
  readonly minimapParcels = computed<MinimapParcel[]>(() => {
    const tiles = this.gameDTOSignal()?.tiles ?? [];
    return tiles.map(tile => {
      const {u, v} = parcelOrigin(tile.id);
      const shades = ZONE_SHADES[tileShadeKey(tile)] ?? ZONE_SHADES[DEFAULT_ZONE];
      return {id: tile.id, x: u / GRID_COLS, y: v / GRID_ROWS, fill: shades[0]};
    });
  });

  readonly minimapCellW = computed(() => BLOCKS_PER_PARCEL / GRID_COLS);
  readonly minimapCellH = computed(() => BLOCKS_PER_PARCEL / GRID_ROWS);

  get armedBuilding(): BuildingDTO | undefined {
    return this.armedBuildingSignal();
  }

  private subscription = new Subscription();

  gameDTO?: GameDTO;

  skirtLeft = '';
  skirtRight = '';

  hoverParcelId: number | null = null;
  hoverShape: string | null = null;
  selectedTileId: number | null = null;
  selectedShape: string | null = null;
  ghost: Ghost | null = null;

  timeOfDayClass = '';

  isPanning = false;
  showMinimap = true;
  private pointerDown = false;
  private pointerMoved = false;
  private panStart = {clientX: 0, clientY: 0};

  constructor(private gameStore: GameStore,
              private tileService: TileService,
              private placementService: PlacementService,
              private cdr: ChangeDetectorRef) {
  }

  ngOnInit() {
    this.buildSkirt();
    this.subscription.add(
      this.gameStore.gameDTO$.subscribe(gameDTO => {
        if (!gameDTO) {
          return;
        }
        this.gameDTO = gameDTO;
        this.timeOfDayClass = gameDTO.timeOfDay ?? '';
        // Repoints camera bounds to this map's real size and frames the
        // whole map the first time it's seen; a no-op on every later tick
        // of the same game (see CameraStore.configureForMap()).
        this.camera.configureForMap();
        this.buildSkirt();
        this.cdr.markForCheck();
      }));
    this.subscription.add(
      this.placementService.armed$.subscribe(() => {
        this.refreshGhost();
        this.cdr.markForCheck();
      }));
    this.subscription.add(
      this.tileService.tile$.subscribe(tile => {
        this.selectedTileId = tile?.id ?? null;
        this.selectedShape = tile ? this.parcelDiamond(tile.id) : null;
        this.cdr.markForCheck();
      }));
  }

  ngOnDestroy() {
    this.subscription.unsubscribe();
  }

  get viewBox(): string {
    return this.camera.viewBox();
  }

  // ------------------------------------------------------------- rendering

  private buildSkirt() {
    const left = project(0, GRID_ROWS);
    const bottom = project(GRID_COLS, GRID_ROWS);
    const right = project(GRID_COLS, 0);
    this.skirtLeft = `${left.x},${left.y} ${bottom.x},${bottom.y} `
      + `${bottom.x},${bottom.y + SKIRT_DEPTH} ${left.x},${left.y + SKIRT_DEPTH}`;
    this.skirtRight = `${bottom.x},${bottom.y} ${right.x},${right.y} `
      + `${right.x},${right.y + SKIRT_DEPTH} ${bottom.x},${bottom.y + SKIRT_DEPTH}`;
  }

  /** Simple extruded box for buildings without dedicated stamp art. */
  private buildBoxPolygons(u: number, v: number, w: number, d: number,
                           height: number, accentColor?: string): SpritePolygon[] {
    const inset = 0.4;
    const bu = u + inset;
    const bv = v + inset;
    const bw = w - 2 * inset;
    const bd = d - 2 * inset;
    const roofTop = project(bu, bv, height);
    const roofRight = project(bu + bw, bv, height);
    const roofBottom = project(bu + bw, bv + bd, height);
    const roofLeft = project(bu, bv + bd, height);
    const baseLeft = project(bu, bv + bd);
    const baseBottom = project(bu + bw, bv + bd);
    const baseRight = project(bu + bw, bv);
    const accentHeight = Math.min(6, height);
    const accentLeftTop = project(bu, bv + bd, height);
    const accentBottomTop = project(bu + bw, bv + bd, height);
    const accentRightTop = project(bu + bw, bv, height);
    const accentLeftLow = project(bu, bv + bd, height - accentHeight);
    const accentBottomLow = project(bu + bw, bv + bd, height - accentHeight);
    const accentRightLow = project(bu + bw, bv, height - accentHeight);
    return [
      {
        points: `${roofLeft.x},${roofLeft.y} ${roofBottom.x},${roofBottom.y} `
          + `${baseBottom.x},${baseBottom.y} ${baseLeft.x},${baseLeft.y}`,
        fill: BOX_LEFT,
      },
      {
        points: `${roofBottom.x},${roofBottom.y} ${roofRight.x},${roofRight.y} `
          + `${baseRight.x},${baseRight.y} ${baseBottom.x},${baseBottom.y}`,
        fill: BOX_RIGHT,
      },
      {
        points: `${roofTop.x},${roofTop.y} ${roofRight.x},${roofRight.y} `
          + `${roofBottom.x},${roofBottom.y} ${roofLeft.x},${roofLeft.y}`,
        fill: BOX_ROOF,
      },
      {
        points: `${accentLeftTop.x},${accentLeftTop.y} ${accentBottomTop.x},${accentBottomTop.y} `
          + `${accentBottomLow.x},${accentBottomLow.y} ${accentLeftLow.x},${accentLeftLow.y}`,
        fill: this.safeAccent(accentColor),
      },
      {
        points: `${accentBottomTop.x},${accentBottomTop.y} ${accentRightTop.x},${accentRightTop.y} `
          + `${accentRightLow.x},${accentRightLow.y} ${accentBottomLow.x},${accentBottomLow.y}`,
        fill: this.safeAccent(accentColor),
      },
    ];
  }

  private safeAccent(color: string | undefined): string {
    return color && color.trim() !== '' ? color : '#7d8a96';
  }

  private roadCenterLine(seg: RoadSegment): string {
    const from = seg.axis === 'v'
      ? project(seg.u0 + seg.w / 2, seg.v0)
      : project(seg.u0, seg.v0 + seg.d / 2);
    const to = seg.axis === 'v'
      ? project(seg.u0 + seg.w / 2, seg.v0 + seg.d)
      : project(seg.u0 + seg.w, seg.v0 + seg.d / 2);
    return `${from.x},${from.y} ${to.x},${to.y}`;
  }

  private parcelDiamond(parcelId: number): string {
    const {u, v} = parcelOrigin(parcelId);
    return diamondPoints(u, v, BLOCKS_PER_PARCEL, BLOCKS_PER_PARCEL);
  }

  private refreshGhost() {
    const armed = this.armedBuildingSignal();
    if (armed && this.hoverParcelId !== null && this.gameDTO) {
      const valid = this.validParcelIdsSignal().has(this.hoverParcelId);
      const def = mapDefFor(armed.id, armed.category);
      const anchor = footprintAnchor(this.hoverParcelId, def.w, def.d);
      const ghost: Ghost = {
        points: diamondPoints(anchor.u, anchor.v, def.w, def.d),
        valid,
      };
      if (def.stamp && valid) {
        ghost.href = def.stamp.url;
        ghost.box = stampBox(anchor.u, anchor.v, def.w, def.d, def.stamp);
      }
      this.ghost = ghost;
    } else {
      this.ghost = null;
    }
  }

  // ---------------------------------------------------------- interaction

  onPointerDown(event: PointerEvent) {
    if (event.button !== 0) {
      return;
    }
    this.pointerDown = true;
    this.pointerMoved = false;
    this.panStart = {clientX: event.clientX, clientY: event.clientY};
  }

  onPointerMove(event: PointerEvent) {
    if (this.pointerDown) {
      const dx = event.clientX - this.panStart.clientX;
      const dy = event.clientY - this.panStart.clientY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        this.pointerMoved = true;
        this.isPanning = true;
      }
      if (this.isPanning) {
        const rect = this.mapSvg.nativeElement.getBoundingClientRect();
        // Pan relative to the last frame's pointer position, not the drag
        // start, so CameraStore's own clamping (which may reject part of a
        // large jump) never causes the cursor to "detach" from the map.
        this.camera.panByClientDelta(event.movementX, event.movementY, rect.width, rect.height);
        this.panStart = {clientX: event.clientX, clientY: event.clientY};
        this.cdr.markForCheck();
        return;
      }
    }
    this.updateHover(event.clientX, event.clientY);
  }

  onPointerUp(event: PointerEvent) {
    const wasClick = this.pointerDown && !this.pointerMoved;
    this.pointerDown = false;
    this.isPanning = false;
    this.cdr.markForCheck();
    if (wasClick) {
      this.handleClick(event.clientX, event.clientY);
    }
  }

  onPointerLeave() {
    this.pointerDown = false;
    this.isPanning = false;
    this.setHoverParcel(null);
    this.cdr.markForCheck();
  }

  onWheel(event: WheelEvent) {
    event.preventDefault();
    const rect = this.mapSvg.nativeElement.getBoundingClientRect();
    const factor = event.deltaY > 0 ? 1.15 : 1 / 1.15;
    this.camera.zoomBy(factor, (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
    this.cdr.markForCheck();
  }

  onContextMenu(event: MouseEvent) {
    event.preventDefault();
    if (this.armedBuilding) {
      this.placementService.cancel();
    }
  }

  onDragOver(event: DragEvent) {
    if (!this.armedBuilding) {
      return;
    }
    event.preventDefault();
    this.updateHover(event.clientX, event.clientY);
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    this.updateHover(event.clientX, event.clientY);
    this.tryPlaceAt(this.hoverParcelId);
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    if (this.armedBuilding) {
      this.placementService.cancel();
    }
  }

  /** Arrow-key camera panning (FRONTEND_ARCHITECTURE.md §4). Ignored while typing into a form field. */
  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    if (target && /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) {
      return;
    }
    const step: Record<string, [number, number]> = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    };
    const dir = step[event.key];
    if (!dir) {
      return;
    }
    event.preventDefault();
    this.camera.panByKeys(dir[0], dir[1]);
    this.cdr.markForCheck();
  }

  zoomIn() {
    this.camera.zoomStep(1 / 1.3);
    this.cdr.markForCheck();
  }

  zoomOut() {
    this.camera.zoomStep(1.3);
    this.cdr.markForCheck();
  }

  zoomReset() {
    this.camera.fitToMap();
    this.cdr.markForCheck();
  }

  toggleMinimap() {
    this.showMinimap = !this.showMinimap;
  }

  /** Minimap click/drag — jumps the camera to the clicked fraction of the map. */
  onMinimapPointer(event: PointerEvent) {
    const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
    const fracX = (event.clientX - rect.left) / rect.width;
    const fracY = (event.clientY - rect.top) / rect.height;
    this.camera.jumpToFraction(
      Math.min(Math.max(fracX, 0), 1),
      Math.min(Math.max(fracY, 0), 1),
    );
    this.cdr.markForCheck();
  }

  private svgPoint(clientX: number, clientY: number): {x: number; y: number} {
    const rect = this.mapSvg.nativeElement.getBoundingClientRect();
    return {
      x: this.camera.viewX() + ((clientX - rect.left) / rect.width) * this.camera.viewW(),
      y: this.camera.viewY() + ((clientY - rect.top) / rect.height) * this.camera.viewH(),
    };
  }

  private updateHover(clientX: number, clientY: number) {
    const point = this.svgPoint(clientX, clientY);
    const {u, v} = unproject(point.x, point.y);
    this.setHoverParcel(parcelAt(u, v));
  }

  private setHoverParcel(parcelId: number | null) {
    if (parcelId === this.hoverParcelId) {
      return;
    }
    this.hoverParcelId = parcelId;
    this.hoverShape = parcelId !== null ? this.parcelDiamond(parcelId) : null;
    this.refreshGhost();
    this.cdr.markForCheck();
  }

  private handleClick(clientX: number, clientY: number) {
    const point = this.svgPoint(clientX, clientY);
    const {u, v} = unproject(point.x, point.y);
    const parcelId = parcelAt(u, v);
    if (parcelId === null || !this.gameDTO) {
      return;
    }
    if (this.armedBuilding) {
      this.tryPlaceAt(parcelId);
      return;
    }
    const tile = this.gameDTO.tiles.find(candidate => candidate.id === parcelId);
    if (tile) {
      this.tileService.setTile(tile);
      this.tileService.setSelectedBuilding(tile.building ?? undefined);
    }
  }

  private tryPlaceAt(parcelId: number | null) {
    if (parcelId === null || !this.gameDTO || !this.armedBuilding) {
      return;
    }
    if (!this.validParcelIdsSignal().has(parcelId)) {
      return;
    }
    const tile = this.gameDTO.tiles.find(candidate => candidate.id === parcelId);
    if (tile) {
      this.placementService.place(tile, this.gameDTO);
    }
  }
}
