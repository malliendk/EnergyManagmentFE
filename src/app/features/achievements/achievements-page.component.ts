import {Component} from '@angular/core';
import {NavbarComponent} from '../../game-dto/navbar/navbar.component';
import {AchievementsComponent} from '../../achievements/achievements.component';

/** `/game/:gameId/achievements` — the F9 achievements gallery (FRONTEND_ARCHITECTURE.md §12). */
@Component({
  selector: 'app-achievements-page',
  standalone: true,
  imports: [NavbarComponent, AchievementsComponent],
  template: `
    <app-navbar></app-navbar>
    <app-achievements></app-achievements>
  `,
})
export class AchievementsPageComponent {
}
