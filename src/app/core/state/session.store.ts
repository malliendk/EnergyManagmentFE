import {Injectable, signal} from '@angular/core';
import {Supervisor} from '../../dtos/supervisor';

/**
 * Small client-only session state that has no server-side home yet.
 *
 * `chosenSupervisor` / `perkLevels`: the backend has no `GameDTO.supervisor`
 * sub-object and no `GET .../supervisor` endpoint (verified against the live
 * `/v3/api-docs` — `PUT /api/games/{id}/supervisor/perks` exists and returns
 * a full `GameDTO`, but that `GameDTO` never carries which supervisor was
 * picked or the current perk levels). This store remembers the catalog
 * supervisor chosen at game creation and increments perk levels optimistically
 * on a successful `spendPerk` call. It is NOT server truth and will drift on
 * reload/multi-tab — flagged in the F1 report as a backend gap for F7.
 */
@Injectable({providedIn: 'root'})
export class SessionStore {

  private readonly supervisorSignal = signal<Supervisor | undefined>(undefined);
  readonly chosenSupervisor = this.supervisorSignal.asReadonly();

  private static readonly ZERO_LEVELS: Record<string, number> = {gold: 0, popularity: 0, research: 0, grid: 0};

  private readonly perkLevelsSignal = signal<Record<string, number>>({...SessionStore.ZERO_LEVELS});
  readonly perkLevels = this.perkLevelsSignal.asReadonly();

  chooseSupervisor(supervisor: Supervisor) {
    this.supervisorSignal.set(supervisor);
    this.perkLevelsSignal.set({
      gold: supervisor.perkGoldLevel ?? 0,
      popularity: supervisor.perkPopularityLevel ?? 0,
      research: supervisor.perkResearchLevel ?? 0,
      grid: supervisor.perkGridLevel ?? 0,
    });
  }

  bumpPerk(perk: string) {
    this.perkLevelsSignal.update(levels => ({...levels, [perk]: (levels[perk] ?? 0) + 1}));
  }

  clear() {
    this.supervisorSignal.set(undefined);
    this.perkLevelsSignal.set({...SessionStore.ZERO_LEVELS});
  }
}
