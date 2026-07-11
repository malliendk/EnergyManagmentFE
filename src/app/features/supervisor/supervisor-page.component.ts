import {Component, inject} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {GameStore} from '../../core/state/game.store';
import {NavbarComponent} from '../../game-dto/navbar/navbar.component';
import {SupervisorComponent} from '../../game-dto/supervisor/supervisor.component';

/** `/game/:gameId/supervisor` — the perk-upgrade dashboard (§10.2's full leader-dashboard is F7). */
@Component({
  selector: 'app-supervisor-page',
  standalone: true,
  imports: [NavbarComponent, SupervisorComponent],
  template: `
    <app-navbar></app-navbar>
    <app-supervisor
      [gameDTO]="game()"
      [isInitiatingGame]="false"
      [isDashboardOpen]="true">
    </app-supervisor>
  `,
})
export class SupervisorPageComponent {
  private readonly gameStore = inject(GameStore);
  readonly game = toSignal(this.gameStore.gameDTO$, {initialValue: undefined});
}
