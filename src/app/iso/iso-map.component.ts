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
  signal,
  ViewChild,
} from '@angular/core';
import {NgClass} from '@angular/common';
import {Subscription} from 'rxjs';
import {GameDTO} from '../dtos/gameDTO';
import {Tile} from '../dtos/tile';
import {BuildingDTO} from '../dtos/buildingDTO';
import {GameDTOService} from '../services/game-dto.service';
import {TileService} from '../services/tile.service';
import {BuildingService} from '../services/building.service';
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
  WORLD_HEIGHT,
  WORLD_WIDTH,
  GRID_COLS,
  GRID_ROWS,
  diamondPoints,
  depthKey,
  footprintAnchor,
  parcelAt,
  parcelOrigin,
  project,
  stampBox,
  unproject,
} from './iso-projection';
import {mapDefFor} from './building-catalog';
import {blockShade} from './zone-shades';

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

const BOX_ROOF = '#e7e1d3';
const BOX_LEFT = '#cfc8b8';
const BOX_RIGHT = '#b3ab9a';
const SKIRT_DEPTH = 28;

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

  private readonly gameDTOSignal = toSignal(inject(GameDTOService).gameDTO$, {initialValue: null});

  /** street strips + dashed center lines, derived live from placed buildings */
  readonly roadShapes = computed(() => this.roadNetwork.segments().map(seg => ({
    id: seg.id,
    points: diamondPoints(seg.u0, seg.v0, seg.w, seg.d),
    line: this.roadCenterLine(seg),
  })));

  /** concrete sidewalks flanking every street */
  readonly sidewalkShapes = computed(() => this.roadNetwork.segments()
    .flatMap(sidewalkRects)
    .map(rect => ({id: rect.id, points: diamondPoints(rect.u0, rect.v0, rect.w, rect.d)})));

  /** walkways from connected buildings to their street */
  readonly footpathShapes = computed(() => deriveFootpaths(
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
  ).map(rect => ({id: rect.id, points: diamondPoints(rect.u0, rect.v0, rect.w, rect.d)})));

  private subscription = new Subscription();

  gameDTO?: GameDTO;
  armedBuilding?: BuildingDTO;

  terrainBlocks: TerrainBlock[] = [];
  parcelShapes: ParcelShape[] = [];
  invalidShapes: ParcelShape[] = [];

  /** Building sprites; merged with power poles into one depth-sorted stack. */
  private buildingSprites = signal<Sprite[]>([]);

  readonly renderItems = computed<RenderItem[]>(() => {
    const items: RenderItem[] = [
      ...this.buildingSprites().map(sprite => ({
        kind: 'building' as const,
        key: `building-${sprite.tileId}`,
        depth: sprite.depth,
        sprite,
      })),
      ...this.power.poles().map(pole => ({
        kind: 'pole' as const,
        key: pole.id,
        depth: pole.depth,
        pole,
      })),
    ];
    return items.sort((a, b) => a.depth - b.depth);
  });

  skirtLeft = '';
  skirtRight = '';

  hoverParcelId: number | null = null;
  hoverShape: string | null = null;
  selectedTileId: number | null = null;
  selectedShape: string | null = null;
  ghost: Ghost | null = null;

  timeOfDayClass = '';

  // viewBox state (pan/zoom)
  viewX = 0;
  viewY = 0;
  viewW = WORLD_WIDTH;
  viewH = WORLD_HEIGHT;

  isPanning = false;
  private pointerDown = false;
  private pointerMoved = false;
  private panStart = {clientX: 0, clientY: 0, viewX: 0, viewY: 0};

  private terrainSignature = '';
  private validParcelIds = new Set<number>();

  constructor(private gameDTOService: GameDTOService,
              private tileService: TileService,
              private buildingService: BuildingService,
              private placementService: PlacementService,
              private cdr: ChangeDetectorRef) {
  }

  ngOnInit() {
    this.buildSkirt();
    this.subscription.add(
      this.gameDTOService.gameDTO$.subscribe(gameDTO => {
        if (!gameDTO) {
          return;
        }
        this.gameDTO = gameDTO;
        this.timeOfDayClass = gameDTO.timeOfDay ?? '';
        this.rebuildTerrain(gameDTO.tiles);
        this.rebuildSprites(gameDTO.tiles);
        this.rebuildValidity();
        this.cdr.markForCheck();
      }));
    this.subscription.add(
      this.placementService.armed$.subscribe(armed => {
        this.armedBuilding = armed;
        this.rebuildValidity();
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
    return `${this.viewX} ${this.viewY} ${this.viewW} ${this.viewH}`;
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

  private rebuildTerrain(tiles: Tile[]) {
    const signature = tiles.map(tile => tile.zoneType).join('|');
    if (signature === this.terrainSignature) {
      return;
    }
    this.terrainSignature = signature;
    const blocks: TerrainBlock[] = [];
    const parcels: ParcelShape[] = [];
    for (const tile of tiles) {
      const {u, v} = parcelOrigin(tile.id);
      for (let du = 0; du < BLOCKS_PER_PARCEL; du++) {
        for (let dv = 0; dv < BLOCKS_PER_PARCEL; dv++) {
          const bu = u + du;
          const bv = v + dv;
          blocks.push({
            key: `${bu},${bv}`,
            points: diamondPoints(bu, bv, 1, 1),
            fill: blockShade(tile.zoneType, bu, bv),
          });
        }
      }
      parcels.push({id: tile.id, points: this.parcelDiamond(tile.id)});
    }
    this.terrainBlocks = blocks;
    this.parcelShapes = parcels;
  }

  private rebuildSprites(tiles: Tile[]) {
    const sprites: Sprite[] = [];
    for (const tile of tiles) {
      if (!tile.building) {
        continue;
      }
      const def = mapDefFor(tile.building.id, tile.building.category);
      const anchor = footprintAnchor(tile.id, def.w, def.d);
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
    this.buildingSprites.set(sprites);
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

  private rebuildValidity() {
    if (this.armedBuilding && this.gameDTO) {
      this.validParcelIds = this.placementService
        .validParcelIds(this.armedBuilding, this.gameDTO);
      this.invalidShapes = this.gameDTO.tiles
        .filter(tile => !this.validParcelIds.has(tile.id))
        .map(tile => ({id: tile.id, points: this.parcelDiamond(tile.id)}));
    } else {
      this.validParcelIds = new Set<number>();
      this.invalidShapes = [];
    }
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
    if (this.armedBuilding && this.hoverParcelId !== null && this.gameDTO) {
      const valid = this.validParcelIds.has(this.hoverParcelId);
      const def = mapDefFor(this.armedBuilding.id, this.armedBuilding.category);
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
    this.panStart = {
      clientX: event.clientX,
      clientY: event.clientY,
      viewX: this.viewX,
      viewY: this.viewY,
    };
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
        this.viewX = this.panStart.viewX - dx * (this.viewW / rect.width);
        this.viewY = this.panStart.viewY - dy * (this.viewH / rect.height);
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
    const factor = event.deltaY > 0 ? 1.15 : 1 / 1.15;
    this.zoomBy(factor, event.clientX, event.clientY);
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

  zoomIn() {
    this.zoomByCenter(1 / 1.3);
  }

  zoomOut() {
    this.zoomByCenter(1.3);
  }

  zoomReset() {
    this.viewX = 0;
    this.viewY = 0;
    this.viewW = WORLD_WIDTH;
    this.viewH = WORLD_HEIGHT;
    this.cdr.markForCheck();
  }

  private zoomByCenter(factor: number) {
    const rect = this.mapSvg.nativeElement.getBoundingClientRect();
    this.zoomBy(factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
  }

  private zoomBy(factor: number, clientX: number, clientY: number) {
    const rect = this.mapSvg.nativeElement.getBoundingClientRect();
    const newW = Math.min(Math.max(this.viewW * factor, WORLD_WIDTH / 8), WORLD_WIDTH * 1.2);
    const scale = newW / this.viewW;
    const fx = (clientX - rect.left) / rect.width;
    const fy = (clientY - rect.top) / rect.height;
    this.viewX = this.viewX + fx * this.viewW * (1 - scale);
    this.viewY = this.viewY + fy * this.viewH * (1 - scale);
    this.viewW = newW;
    this.viewH = this.viewH * scale;
    this.cdr.markForCheck();
  }

  private svgPoint(clientX: number, clientY: number): {x: number; y: number} {
    const rect = this.mapSvg.nativeElement.getBoundingClientRect();
    return {
      x: this.viewX + ((clientX - rect.left) / rect.width) * this.viewW,
      y: this.viewY + ((clientY - rect.top) / rect.height) * this.viewH,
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
      this.buildingService.setBuildingInGame(tile.building ?? undefined);
    }
  }

  private tryPlaceAt(parcelId: number | null) {
    if (parcelId === null || !this.gameDTO || !this.armedBuilding) {
      return;
    }
    if (!this.validParcelIds.has(parcelId)) {
      return;
    }
    const tile = this.gameDTO.tiles.find(candidate => candidate.id === parcelId);
    if (tile) {
      this.placementService.place(tile, this.gameDTO);
    }
  }
}
