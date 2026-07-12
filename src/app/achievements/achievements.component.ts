import {Component, OnInit, computed, inject} from '@angular/core';
import {CommonModule} from '@angular/common';
import {GameStore} from '../core/state/game.store';
import {CatalogStore} from '../core/state/catalog.store';
import {RawAchievementDTO} from '../core/api/api-types';

interface AchievementViewModel {
  achievement: RawAchievementDTO;
  earned: boolean;
}

/**
 * `/game/:gameId/achievements` — F9-scope gallery (FRONTEND_ARCHITECTURE.md §12), kept simple per
 * the owner's "this can be small for now": earned vs. not-yet-earned against the 7 catalog
 * definitions, plus the derived hierarchy score (§12's `Σ achievement points`; the `+ level x 10`
 * half needs supervisor level data this pass doesn't have wired, so the score shown here is the
 * achievement-points component only — flagged in the template, not silently presented as final).
 */
@Component({
  selector: 'app-achievements',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './achievements.component.html',
  styleUrl: './achievements.component.css',
})
export class AchievementsComponent implements OnInit {

  private readonly gameStore = inject(GameStore);
  private readonly catalog = inject(CatalogStore);

  readonly game = this.gameStore.game;
  readonly achievements = this.catalog.achievements;

  readonly viewModels = computed<AchievementViewModel[]>(() => {
    const earnedIds = new Set(this.game()?.raw.achievements ?? []);
    return this.achievements().map(achievement => ({
      achievement,
      earned: !!achievement.id && earnedIds.has(achievement.id),
    }));
  });

  readonly earnedCount = computed(() => this.viewModels().filter(vm => vm.earned).length);

  readonly totalPoints = computed(() =>
    this.viewModels()
      .filter(vm => vm.earned)
      .reduce((sum, vm) => sum + (vm.achievement.points ?? 0), 0));

  ngOnInit() {
    if (this.catalog.achievements().length === 0) {
      this.catalog.loadAchievements().subscribe();
    }
  }
}
