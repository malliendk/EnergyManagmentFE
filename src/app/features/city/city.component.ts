import {Component, inject} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {GameStore} from '../../core/state/game.store';
import {NavbarComponent} from '../../game-dto/navbar/navbar.component';
import {DaytimeWeatherComponent} from '../../daytime-weather/daytime-weather.component';
import {BuildingDashboardComponent} from '../../building-dashboard/building-dashboard.component';
import {EventComponent} from '../../game-dto/event/event.component';
import {ModalComponent} from '../../components/modal/modal.component';

/**
 * `/game/:gameId` — the main play screen: navbar + map viewport + build
 * panel + event modal. Replaces the old `AppComponent`'s `dashboardType ===
 * 'buildings'` branch.
 */
@Component({
  selector: 'app-city',
  standalone: true,
  imports: [NavbarComponent, DaytimeWeatherComponent, BuildingDashboardComponent, EventComponent, ModalComponent],
  templateUrl: './city.component.html',
  styleUrl: './city.component.css',
})
export class CityComponent {

  private readonly gameStore = inject(GameStore);
  readonly game = toSignal(this.gameStore.gameDTO$, {initialValue: undefined});

  readonly isVictory = () => this.game()?.status === 'WON';
  readonly isLoss = () => this.game()?.status === 'LOST';
}
