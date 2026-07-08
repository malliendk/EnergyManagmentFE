import {computed, inject, Injectable} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {Tile} from '../dtos/tile';
import {GameDTOService} from './game-dto.service';
import {RoadNetworkService, RoadSegment, isRoadRelevant} from './road-network.service';
import {PARCEL_COLS} from '../iso/iso-projection';
import {
  CATEGORY_CITY_HIGHLIGHT,
  CATEGORY_COMMERCIAL,
  CATEGORY_HOUSING,
  CATEGORY_PUBLIC_FACILITY,
} from '../constants/constants';

/**
 * Rewards for being on the street network. Connection is never REQUIRED —
 * players can found separate districts freely — but a connected building
 * yields extra income on top of its own stats:
 *   housing → popularity, commercial → gold, library/university → research,
 *   town hall → a little of everything, attractions → gold + popularity.
 * Purely frontend-derived (the backend knows nothing about roads); the
 * navbar shows the bonuses as a distinct road-bonus layer next to the
 * base incomes.
 */

export interface RoadBonus {
  goldIncome: number;
  popularityIncome: number;
  researchIncome: number;
  environmentalScore: number;
}

const ZERO: RoadBonus = {goldIncome: 0, popularityIncome: 0, researchIncome: 0, environmentalScore: 0};

const BONUS_BY_NAME: Record<string, RoadBonus> = {
  'Town Hall': {goldIncome: 20, popularityIncome: 2, researchIncome: 5, environmentalScore: 2},
  'Library': {...ZERO, researchIncome: 10},
  'Universiteit': {...ZERO, researchIncome: 20},
  'Swimming Pool': {...ZERO, popularityIncome: 3},
};

const BONUS_BY_CATEGORY: Record<string, RoadBonus> = {
  [CATEGORY_HOUSING]: {...ZERO, popularityIncome: 2},
  [CATEGORY_COMMERCIAL]: {...ZERO, goldIncome: 25},
  [CATEGORY_PUBLIC_FACILITY]: {...ZERO, popularityIncome: 2, researchIncome: 3},
  [CATEGORY_CITY_HIGHLIGHT]: {...ZERO, goldIncome: 15, popularityIncome: 3},
};

export function roadBonusFor(name: string, category: string): RoadBonus {
  return BONUS_BY_NAME[name] ?? BONUS_BY_CATEGORY[category] ?? ZERO;
}

/** parcels bordered by at least one street piece (segment ids are lattice edges) */
export function frontageParcelIds(segments: RoadSegment[]): Set<number> {
  const parcels = new Set<number>();
  for (const seg of segments) {
    const [, o, cxs, cys] = seg.id.split('-');
    const cx = +cxs;
    const cy = +cys;
    if (o === 'v') {
      parcels.add(cy * PARCEL_COLS + cx - 1);
      parcels.add(cy * PARCEL_COLS + cx);
    } else {
      parcels.add((cy - 1) * PARCEL_COLS + cx);
      parcels.add(cy * PARCEL_COLS + cx);
    }
  }
  return parcels;
}

export interface RoadBonusReport {
  totals: RoadBonus;
  connectedCount: number;
  perParcel: Map<number, RoadBonus>;
}

export function computeRoadBonuses(tiles: Tile[], segments: RoadSegment[]): RoadBonusReport {
  const frontage = frontageParcelIds(segments);
  const totals: RoadBonus = {...ZERO};
  const perParcel = new Map<number, RoadBonus>();
  let connectedCount = 0;
  for (const tile of tiles) {
    if (!tile.building || !isRoadRelevant(tile) || !frontage.has(tile.id)) {
      continue;
    }
    const bonus = roadBonusFor(tile.building.name, tile.building.category);
    if (bonus === ZERO) {
      continue;
    }
    connectedCount++;
    perParcel.set(tile.id, bonus);
    totals.goldIncome += bonus.goldIncome;
    totals.popularityIncome += bonus.popularityIncome;
    totals.researchIncome += bonus.researchIncome;
    totals.environmentalScore += bonus.environmentalScore;
  }
  return {totals, connectedCount, perParcel};
}

@Injectable({
  providedIn: 'root'
})
export class RoadBonusService {

  private gameDTOService = inject(GameDTOService);
  private roadNetwork = inject(RoadNetworkService);

  private gameDTO = toSignal(this.gameDTOService.gameDTO$, {initialValue: null});

  readonly report = computed(() =>
    computeRoadBonuses(this.gameDTO()?.tiles ?? [], this.roadNetwork.segments()));

  readonly totals = computed(() => this.report().totals);

  bonusForParcel(parcelId: number): RoadBonus | undefined {
    return this.report().perParcel.get(parcelId);
  }
}
