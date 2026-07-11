import {Component, inject} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {GameStore} from '../../core/state/game.store';
import {NavbarComponent} from '../../game-dto/navbar/navbar.component';
import {TownHallDashboardComponent} from '../../components/townhall-dashboard/town-hall-dashboard.component';

/** `/game/:gameId/townhall` */
@Component({
  selector: 'app-townhall-page',
  standalone: true,
  imports: [NavbarComponent, TownHallDashboardComponent],
  template: `
    <app-navbar></app-navbar>
    @if (game(); as gameDTO) {
      <app-townhall-dashboard [gameDTO]="gameDTO"></app-townhall-dashboard>
    }
  `,
})
export class TownhallPageComponent {
  private readonly gameStore = inject(GameStore);
  readonly game = toSignal(this.gameStore.gameDTO$, {initialValue: undefined});
}
