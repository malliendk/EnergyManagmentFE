import {Tile} from './tile';
import {District} from './district';
import {
  RawActiveModifier,
  RawGameDTO,
  RawIncomeBreakdownEntry,
  RawPendingEvent,
} from '../core/api/api-types';

/**
 * The live game, enriched by `GameStore` from the backend's `RawGameDTO`.
 * Nested backend truth (`resources`/`incomes`/`energy`/`clock`/`population`)
 * is kept as-is; flattened convenience fields mirror the OLD flat shape
 * (`funds`, `timeOfDay`, lowercased `weatherType`, …) so the branch's
 * existing components (navbar, daytime-weather, factory-dashboard, …) keep
 * working with minimal changes. Always prefer the nested fields in new code.
 */
export interface GameDTO {
  gameId: string;
  mode: 'SCENARIO' | 'SANDBOX' | 'EXPLORE';
  mapId: string;
  status: 'RUNNING' | 'WON' | 'LOST';

  // --- flattened compatibility fields (derived, see resources/incomes/clock) ---
  funds: number;
  popularity: number;
  research: number;
  goldIncome: number;
  popularityIncome: number;
  researchIncome: number;
  energyProduction: number;
  energyConsumption: number;
  gridCapacity: number;
  gridLoad: number;
  housing: number;
  /** lowercase: 'morning' | 'afternoon' | 'evening' | 'night' */
  timeOfDay: string;
  /** lowercase: 'sunny' | 'moderate' | 'overcast' | 'rainy' */
  weatherType: string;

  // --- nested backend truth ---
  environmentalScore: number;
  incomeBreakdown: RawIncomeBreakdownEntry[];
  activeModifiers: RawActiveModifier[];
  pendingEvent: RawPendingEvent | null | undefined;
  /** true once this game's per-game investor-event pool is drained and no offer is open — see EVENTS_AND_BALANCE_REVIEW.md (a.3). */
  eventsExhausted: boolean;
  difficulty: RawGameDTO['difficulty'];
  districts: District[];
  tiles: Tile[];

  raw: RawGameDTO;
}
