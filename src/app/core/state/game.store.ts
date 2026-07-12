import {computed, inject, Injectable, signal} from '@angular/core';
import {toObservable} from '@angular/core/rxjs-interop';
import {map, Observable, tap} from 'rxjs';
import {GamesApi} from '../api/games.api';
import {CatalogStore} from './catalog.store';
import {configureGrid} from '../../iso/iso-projection';
import {GameDTO} from '../../dtos/gameDTO';
import {BuildingInGame} from '../../dtos/buildingInGame';
import {Tile} from '../../dtos/tile';
import {
  BuildingPurchaseRequest,
  CreateGameRequest,
  PerkRequest,
  PlantScalingRequest,
  PowerlinePurchaseRequest,
  RawBuildingInGame,
  RawGameDTO,
  RawTile,
  SolarPurchaseRequest,
} from '../api/api-types';
import {BuildingDTO} from '../../dtos/buildingDTO';

const EMPTY_BUILDING: BuildingDTO = {
  id: 0, name: 'Unknown', category: '', description: '', allowedZoneTypes: [],
  canBePurchased: false, color: '#7d8a96', imageUri: '', modelUrl: '', price: 0,
  energyProduction: 0, energyConsumption: 0, environmentalScore: 0, goldIncome: 0,
  gridCapacity: 0, housing: 0, housingRequirement: 0, popularityCost: 0,
  popularityIncome: 0, researchIncome: 0, solarPanelAmount: 0, solarPanelCapacity: 0,
  raw: {} as any,
};

/**
 * `GameStore` — the single writer of live game state (see
 * FRONTEND_ARCHITECTURE.md §3). Inputs: REST responses (this file) + SSE
 * events (`SseService`, which calls `applyRaw()`). Everything else is meant
 * to be `computed()` off `game`.
 *
 * Compatibility note: the branch's existing renderers (iso-map, walk-view,
 * road-network, power-network, road-bonus, build-menu, placement.service)
 * were written against the OLD flat DTO shapes and consume game state as an
 * RxJS stream (`toSignal(gameDTOService.gameDTO$)`). Rather than rewrite
 * ~2,000 lines of proven, tested rendering code for this foundation pass,
 * `applyRaw()` enriches every incoming `RawGameDTO` into the flatter
 * `GameDTO` shape those files already expect (see `dtos/gameDTO.ts` /
 * `dtos/buildingInGame.ts` header comments) and `gameDTO$` bridges the
 * `game` signal back to an Observable via `toObservable`. New code (stores,
 * dashboards) should prefer the `game` signal and the nested backend truth
 * (`raw`, `districts`, etc.) directly.
 */
@Injectable({providedIn: 'root'})
export class GameStore {

  private readonly api = inject(GamesApi);
  private readonly catalog = inject(CatalogStore);

  private readonly gameSignal = signal<GameDTO | undefined>(undefined);
  readonly game = this.gameSignal.asReadonly();

  /** RxJS compatibility bridge for the branch's existing computed()-over-observable code. */
  readonly gameDTO$: Observable<GameDTO | undefined> = toObservable(this.gameSignal);

  readonly funds = computed(() => this.gameSignal()?.funds ?? 0);
  readonly popularity = computed(() => this.gameSignal()?.popularity ?? 0);
  readonly research = computed(() => this.gameSignal()?.research ?? 0);
  readonly tiles = computed(() => this.gameSignal()?.tiles ?? []);
  readonly districts = computed(() => this.gameSignal()?.districts ?? []);
  readonly status = computed(() => this.gameSignal()?.status);

  getGameDTO(): GameDTO | undefined {
    return this.gameSignal();
  }

  setGameDTO(dto: GameDTO) {
    this.gameSignal.set(dto);
  }

  /** Ingests a raw backend GameDTO (REST response or SSE `game-update` payload). */
  applyRaw(raw: RawGameDTO): GameDTO {
    const mapSize = this.inferMapSize(raw.tiles ?? []);
    configureGrid(mapSize.cols, mapSize.rows);
    const enriched = this.enrich(raw);
    this.gameSignal.set(enriched);
    return enriched;
  }

  private inferMapSize(tiles: RawTile[]): {cols: number; rows: number} {
    let cols = 10;
    let rows = 8;
    for (const t of tiles) {
      if ((t.col ?? 0) + 1 > cols) cols = (t.col ?? 0) + 1;
      if ((t.row ?? 0) + 1 > rows) rows = (t.row ?? 0) + 1;
    }
    return {cols, rows};
  }

  private enrich(raw: RawGameDTO): GameDTO {
    const resources = raw.resources ?? {};
    const incomes = raw.incomes ?? {};
    const energy = raw.energy ?? {};
    const clock = raw.clock ?? {};
    const population = raw.population ?? {};
    return {
      gameId: raw.gameId ?? '',
      mode: (raw.mode as GameDTO['mode']) ?? 'SCENARIO',
      mapId: raw.mapId ?? '',
      status: (raw.status as GameDTO['status']) ?? 'RUNNING',
      funds: resources.funds ?? 0,
      popularity: resources.popularity ?? 0,
      research: resources.research ?? 0,
      goldIncome: incomes.gold ?? 0,
      popularityIncome: incomes.popularity ?? 0,
      researchIncome: incomes.research ?? 0,
      energyProduction: energy.production ?? 0,
      energyConsumption: energy.consumption ?? 0,
      gridCapacity: energy.gridCapacity ?? 0,
      gridLoad: energy.gridCapacity ? (energy.consumption ?? 0) / energy.gridCapacity : 0,
      housing: population.households ?? 0,
      timeOfDay: (clock.timeOfDay ?? 'AFTERNOON').toLowerCase(),
      weatherType: (clock.weather ?? 'SUNNY').toLowerCase(),
      environmentalScore: raw.environmentalScore ?? 0,
      incomeBreakdown: incomes.breakdown ?? [],
      activeModifiers: raw.activeModifiers ?? [],
      pendingEvent: raw.pendingEvent,
      eventsExhausted: raw.eventsExhausted ?? false,
      difficulty: raw.difficulty,
      districts: raw.districts ?? [],
      tiles: (raw.tiles ?? []).map(t => this.enrichTile(t)),
      raw,
    };
  }

  private enrichTile(raw: RawTile): Tile {
    return {
      id: raw.id ?? 0,
      col: raw.col ?? 0,
      row: raw.row ?? 0,
      terrain: (raw.terrain as Tile['terrain']) ?? 'GRASS',
      waterKind: (raw.waterKind as Tile['waterKind']) ?? null,
      zone: (raw.zone as Tile['zone']) ?? 'NONE',
      owned: raw.owned ?? false,
      explored: raw.explored ?? true,
      hasPowerLine: raw.hasPowerLine ?? false,
      hasBridge: raw.hasBridge ?? false,
      building: raw.building ? this.enrichBuilding(raw.building, raw.id ?? 0) : undefined,
    };
  }

  private enrichBuilding(raw: RawBuildingInGame, tileId: number): BuildingInGame {
    const catalogEntry = this.catalog.byId(raw.buildingId ?? -1) ?? EMPTY_BUILDING;
    return {
      id: catalogEntry.id,
      instanceId: raw.instanceId ?? 0,
      tileId,
      category: catalogEntry.category,
      color: catalogEntry.color,
      canBePurchased: catalogEntry.canBePurchased,
      description: catalogEntry.description,
      energyProduction: catalogEntry.energyProduction,
      energyConsumption: catalogEntry.energyConsumption,
      environmentalScore: catalogEntry.environmentalScore,
      goldIncome: catalogEntry.goldIncome,
      gridCapacity: catalogEntry.gridCapacity,
      housing: catalogEntry.housing,
      housingRequirement: catalogEntry.housingRequirement,
      imageUri: catalogEntry.imageUri,
      modelUrl: catalogEntry.modelUrl,
      name: catalogEntry.name,
      researchIncome: catalogEntry.researchIncome,
      popularityCost: catalogEntry.popularityCost,
      popularityIncome: catalogEntry.popularityIncome,
      price: catalogEntry.price,
      solarPanelAmount: raw.solarPanels ?? 0,
      solarPanelCapacity: catalogEntry.solarPanelCapacity,
      productionScale: raw.productionScale ?? 1,
      raw,
    };
  }

  // --------------------------------------------------------------- REST

  create(request: CreateGameRequest): Observable<GameDTO> {
    return this.api.create(request).pipe(map(raw => this.applyRaw(raw)));
  }

  refresh(gameId: string): Observable<GameDTO> {
    return this.api.get(gameId).pipe(map(raw => this.applyRaw(raw)));
  }

  purchaseBuilding(gameId: string, request: BuildingPurchaseRequest): Observable<GameDTO> {
    return this.api.purchaseBuilding(gameId, request).pipe(map(raw => this.applyRaw(raw)));
  }

  purchasePowerline(gameId: string, request: PowerlinePurchaseRequest): Observable<GameDTO> {
    return this.api.purchasePowerline(gameId, request).pipe(map(raw => this.applyRaw(raw)));
  }

  purchaseSolar(gameId: string, request: SolarPurchaseRequest): Observable<GameDTO> {
    return this.api.purchaseSolar(gameId, request).pipe(map(raw => this.applyRaw(raw)));
  }

  setPlantScaling(gameId: string, tileId: number, request: PlantScalingRequest): Observable<GameDTO> {
    return this.api.setPlantScaling(gameId, tileId, request).pipe(map(raw => this.applyRaw(raw)));
  }

  spendPerk(gameId: string, request: PerkRequest): Observable<GameDTO> {
    return this.api.spendPerk(gameId, request).pipe(map(raw => this.applyRaw(raw)));
  }

  acceptEvent(gameId: string, eventId: number, tileId: number): Observable<GameDTO> {
    return this.api.acceptEvent(gameId, eventId, {tileId}).pipe(map(raw => this.applyRaw(raw)));
  }

  rejectEvent(gameId: string, eventId: number): Observable<GameDTO> {
    return this.api.rejectEvent(gameId, eventId).pipe(map(raw => this.applyRaw(raw)));
  }

  startResearch(gameId: string, techId: string): Observable<GameDTO> {
    return this.api.startResearch(gameId, techId).pipe(map(raw => this.applyRaw(raw)));
  }

  buyLand(gameId: string, tileIds: number[]): Observable<GameDTO> {
    return this.api.buyLand(gameId, {tileIds}).pipe(map(raw => this.applyRaw(raw)));
  }

  rezone(gameId: string, tileIds: number[], zone: string): Observable<GameDTO> {
    return this.api.rezone(gameId, {tileIds, zone: zone as any}).pipe(map(raw => this.applyRaw(raw)));
  }
}
