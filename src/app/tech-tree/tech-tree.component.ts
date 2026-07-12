import {Component, OnInit, computed, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {GameStore} from '../core/state/game.store';
import {CatalogStore} from '../core/state/catalog.store';
import {RawTechDTO} from '../core/api/api-types';
import {LABORATORY_ID, UNIVERSITY_ID} from '../constants/constants';

type TechStatus = 'known' | 'active' | 'available' | 'locked';

interface TechViewModel {
  tech: RawTechDTO;
  status: TechStatus;
  /** why a locked tech can't be researched yet — shown instead of a silent grey-out. */
  lockReason?: string;
  /** 0-100, only meaningful while status === 'active' */
  progressPercent?: number;
}

/**
 * `/game/:gameId/research` — F8 tech-tree view (FRONTEND_ARCHITECTURE.md §11). Shows the 9
 * catalog techs grouped by their institution branch (University / Laboratory) with
 * known/active/available/locked status and a Research action. Deliberately plain: the two-column
 * SVG node graph with catenary-curve edges described in §11.3 is a visual-pass concern owned by a
 * separate branch (see the repo's Fable visual-redesign work) — this component's job is correct
 * data wiring, not art.
 *
 * Locking reasons are surfaced explicitly rather than just greying the button out, per
 * EVENTS_AND_BALANCE_REVIEW.md §b: a UNIVERSITY-branch tech needs a University placed, a
 * LABORATORY-branch tech needs a Laboratory placed (the Laboratory itself is now a normal
 * tech-gated *building* purchase, not part of this tree — see build-menu's `requiresTech` gate).
 */
@Component({
  selector: 'app-tech-tree',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './tech-tree.component.html',
  styleUrl: './tech-tree.component.css',
})
export class TechTreeComponent implements OnInit {

  private readonly gameStore = inject(GameStore);
  private readonly catalog = inject(CatalogStore);

  readonly game = this.gameStore.game;
  readonly techs = this.catalog.techs;

  readonly errorMessage = signal<string | undefined>(undefined);
  readonly pendingTechId = signal<string | undefined>(undefined);

  private readonly hasUniversity = computed(() =>
    (this.game()?.tiles ?? []).some(t => t.building?.id === UNIVERSITY_ID));
  private readonly hasLaboratory = computed(() =>
    (this.game()?.tiles ?? []).some(t => t.building?.id === LABORATORY_ID));

  readonly viewModels = computed<TechViewModel[]>(() => {
    const game = this.game();
    const techs = this.techs();
    if (!game) {
      return [];
    }
    const research = game.raw.research;
    const known = new Set(research?.known ?? []);
    const active = research?.active;
    const byId = new Map(techs.map(t => [t.id, t]));

    return techs.map(tech => {
      const id = tech.id ?? '';
      if (known.has(id)) {
        return {tech, status: 'known' as const};
      }
      if (active?.techId === id) {
        const duration = active.durationTicks ?? 0;
        const progress = duration > 0 ? Math.round(100 * (active.progressTicks ?? 0) / duration) : 100;
        return {tech, status: 'active' as const, progressPercent: Math.min(100, Math.max(0, progress))};
      }
      if (active?.techId) {
        const activeName = byId.get(active.techId)?.name ?? active.techId;
        return {tech, status: 'locked' as const, lockReason: `Another research project is already active (${activeName}).`};
      }
      const unmetPrereqs = (tech.prerequisites ?? []).filter(p => !known.has(p));
      if (unmetPrereqs.length > 0) {
        const names = unmetPrereqs.map(p => byId.get(p)?.name ?? p).join(', ');
        return {tech, status: 'locked' as const, lockReason: `Requires: ${names}`};
      }
      if (tech.branch === 'UNIVERSITY' && !this.hasUniversity()) {
        return {tech, status: 'locked' as const, lockReason: 'University-branch techs require a University in your city'};
      }
      if (tech.branch === 'LABORATORY' && !this.hasLaboratory()) {
        return {tech, status: 'locked' as const, lockReason: 'Laboratory-branch techs require a Laboratory in your city'};
      }
      return {tech, status: 'available' as const};
    });
  });

  readonly universityTechs = computed(() => this.viewModels().filter(vm => vm.tech.branch === 'UNIVERSITY'));
  readonly laboratoryTechs = computed(() => this.viewModels().filter(vm => vm.tech.branch === 'LABORATORY'));

  ngOnInit() {
    if (this.catalog.techs().length === 0) {
      this.catalog.loadTechs().subscribe();
    }
  }

  canAfford(tech: RawTechDTO): boolean {
    const game = this.game();
    if (!game) {
      return true;
    }
    return game.research >= (tech.costResearch ?? 0) && game.funds >= (tech.costFunds ?? 0);
  }

  research(vm: TechViewModel) {
    const game = this.game();
    const techId = vm.tech.id;
    if (!game || !techId || vm.status !== 'available') {
      return;
    }
    this.errorMessage.set(undefined);
    this.pendingTechId.set(techId);
    this.gameStore.startResearch(game.gameId, techId).subscribe({
      next: () => this.pendingTechId.set(undefined),
      error: err => {
        this.pendingTechId.set(undefined);
        this.errorMessage.set(err?.error?.message ?? 'Could not start research.');
      },
    });
  }

  dismissError() {
    this.errorMessage.set(undefined);
  }
}
