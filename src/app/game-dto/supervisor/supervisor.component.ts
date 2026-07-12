import {Component, EventEmitter, Input, OnInit, Output, inject} from '@angular/core';
import {PerkViewComponent} from "../../components/perk-view/perk-view.component";
import {GameDTO} from "../../dtos/gameDTO";
import {Supervisor} from "../../dtos/supervisor";
import {CatalogStore} from "../../core/state/catalog.store";
import {GameStore} from "../../core/state/game.store";
import {SessionStore} from "../../core/state/session.store";

/**
 * Dual-purpose, same as the branch original: supervisor PICKER before the
 * game starts, PERK dashboard once it's running.
 *
 * Perk levels/costs are NOT server truth (backend gap — see
 * `SessionStore`'s header comment: `GameDTO` has no `supervisor` sub-object
 * even though `PUT .../supervisor/perks` exists and returns a full
 * `GameDTO`). F1 still kills the *old* level-upgrade bug (mapper copy-paste
 * bugs, optimistic-only global state) by routing every upgrade through the
 * real per-game endpoint one perk at a time — it just can't render the
 * result from `GameDTO` until that endpoint's response carries supervisor
 * state, flagged for F7.
 */
@Component({
  selector: 'app-supervisor',
  templateUrl: './supervisor.component.html',
  styleUrls: ['./supervisor.component.css'],
  imports: [
    PerkViewComponent
  ],
  standalone: true
})
export class SupervisorComponent implements OnInit {

  @Input() gameDTO?: GameDTO;
  @Input() isInitiatingGame!: boolean;
  @Input() isDashboardOpen: boolean = false;
  @Output() passSupervisor = new EventEmitter<Supervisor>();
  @Output() passCityView = new EventEmitter<string>();

  private readonly catalog = inject(CatalogStore);
  private readonly gameStore = inject(GameStore);
  private readonly session = inject(SessionStore);

  supervisors: Supervisor[] = [];
  supervisor?: Supervisor;

  upgradeCostPerLevel: number = 500;

  financeText: string = 'Finance';
  monetizingText: string = 'Gold';
  budgetingText: string = 'Popularity';
  researchText: string = 'Research & Grid';
  innovationText: string = 'Research';
  gridText: string = 'Grid';

  cityViewText: string = 'buildings';

  ngOnInit(): void {
    if (this.isInitiatingGame) {
      this.findAll();
    } else {
      this.supervisor = this.session.chosenSupervisor();
    }
  }

  get perkLevels() {
    return this.session.perkLevels();
  }

  findAll(): void {
    this.catalog.loadSupervisors().subscribe(() => this.supervisors = this.catalog.supervisors());
  }

  selectSupervisor(supervisor: Supervisor) {
    this.supervisor = supervisor;
    this.session.chooseSupervisor(supervisor);
    this.passSupervisor.emit(supervisor);
  }

  isSelected(supervisorId: number): boolean {
    return !!this.supervisor && supervisorId === this.supervisor.id;
  }

  /** Two-letter monogram for the ID-badge placeholder (no portrait art in the catalog yet). */
  initials(name: string | undefined): string {
    if (!name) {
      return '?';
    }
    return name.trim().split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase();
  }

  /** perk-view emits {cost, level, variableName} — variableName maps back to a perk key. */
  processUpgrade(upgrade: {cost: number; level: number; variableName: string}) {
    const perk = this.perkKeyFor(upgrade.variableName);
    if (!perk || !this.gameDTO) {
      return;
    }
    this.gameStore.spendPerk(this.gameDTO.gameId, {perk}).subscribe({
      next: () => this.session.bumpPerk(perk.toLowerCase()),
      error: () => { /* toasted globally by the HTTP error interceptor */ },
    });
  }

  private perkKeyFor(variableName: string): string | null {
    switch (variableName) {
      case this.monetizingText: return 'GOLD';
      case this.budgetingText: return 'POPULARITY';
      case this.innovationText: return 'RESEARCH';
      case this.gridText: return 'GRID';
      default: return null;
    }
  }

  toggleCityView() {
    this.passCityView.emit(this.cityViewText);
  }
}
