import {computed, inject, Injectable, signal} from '@angular/core';
import {toObservable} from '@angular/core/rxjs-interop';
import {tap} from 'rxjs';
import {CatalogApi} from '../api/catalog.api';
import {RawAchievementDTO, RawBuildingDTO, RawSupervisorDTO, RawTechDTO} from '../api/api-types';
import {BuildingDTO} from '../../dtos/buildingDTO';

/** A small deterministic accent color per category, for the procedural iso box art. */
const CATEGORY_COLOR: Record<string, string> = {
  'Energy Production': '#f2c14e',
  'Grid Asset': '#7d8a96',
  'Housing': '#c98a4b',
  'Commercial': '#4b90c9',
  'Power Plant': '#7a4b4b',
  'Public Facility': '#7d4bc9',
  'City Highlight': '#c94b8a',
};

function enrich(raw: RawBuildingDTO): BuildingDTO {
  const stats = raw.stats ?? {};
  return {
    id: raw.id!,
    name: raw.name ?? '',
    category: raw.category ?? '',
    description: '',
    allowedZoneTypes: raw.placement?.zones ?? [],
    canBePurchased: raw.canBePurchased ?? true,
    requiresTech: raw.requiresTech,
    color: CATEGORY_COLOR[raw.category ?? ''] ?? '#7d8a96',
    imageUri: '',
    modelUrl: '',
    price: stats.price ?? 0,
    energyProduction: stats.energyProduction ?? 0,
    energyConsumption: stats.energyConsumption ?? 0,
    environmentalScore: stats.environmentalScore ?? 0,
    goldIncome: stats.goldIncome ?? 0,
    gridCapacity: stats.gridCapacity ?? 0,
    housing: stats.housing ?? 0,
    housingRequirement: 0,
    popularityCost: 0,
    popularityIncome: stats.popularityIncome ?? 0,
    researchIncome: stats.researchIncome ?? 0,
    solarPanelAmount: 0,
    solarPanelCapacity: stats.solarPanelCapacity ?? 0,
    raw,
  };
}

/**
 * Static game-content catalog: purchasable buildings + selectable
 * supervisors, loaded once from `/api/catalog/*`. Signals; `allBuildings$`
 * is an RxJS bridge for the branch's existing `computed()`-over-observable
 * components (build-menu, road-network, …) — see GameStore's header comment
 * for why the bridge exists.
 */
@Injectable({providedIn: 'root'})
export class CatalogStore {

  private readonly api = inject(CatalogApi);

  private readonly buildingsSignal = signal<BuildingDTO[]>([]);
  private readonly supervisorsSignal = signal<RawSupervisorDTO[]>([]);
  private readonly techsSignal = signal<RawTechDTO[]>([]);
  private readonly achievementsSignal = signal<RawAchievementDTO[]>([]);

  readonly buildings = this.buildingsSignal.asReadonly();
  readonly supervisors = this.supervisorsSignal.asReadonly();
  readonly techs = this.techsSignal.asReadonly();
  readonly achievements = this.achievementsSignal.asReadonly();

  /** RxJS compatibility bridge — see `GameStore.gameDTO$`. */
  readonly allBuildings$ = toObservable(this.buildingsSignal);

  private readonly byIdMap = computed(() => new Map(this.buildingsSignal().map(b => [b.id, b])));
  private readonly techByIdMap = computed(() => new Map(this.techsSignal().map(t => [t.id, t])));
  private readonly achievementByIdMap = computed(() => new Map(this.achievementsSignal().map(a => [a.id, a])));

  byId(buildingId: number): BuildingDTO | undefined {
    return this.byIdMap().get(buildingId);
  }

  techById(techId: string): RawTechDTO | undefined {
    return this.techByIdMap().get(techId);
  }

  achievementById(achievementId: string): RawAchievementDTO | undefined {
    return this.achievementByIdMap().get(achievementId);
  }

  loadBuildings() {
    return this.api.buildings().pipe(
      tap(raw => this.buildingsSignal.set(raw.map(enrich))),
    );
  }

  loadSupervisors() {
    return this.api.supervisors().pipe(
      tap(raw => this.supervisorsSignal.set(raw)),
    );
  }

  loadTechs() {
    return this.api.techs().pipe(
      tap(raw => this.techsSignal.set(raw)),
    );
  }

  loadAchievements() {
    return this.api.achievements().pipe(
      tap(raw => this.achievementsSignal.set(raw)),
    );
  }
}
