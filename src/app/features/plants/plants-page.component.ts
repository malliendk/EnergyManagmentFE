import {Component} from '@angular/core';
import {NavbarComponent} from '../../game-dto/navbar/navbar.component';
import {FactoryDashboardComponent} from '../../factory-dashboard/factory-dashboard.component';

/**
 * `/game/:gameId/plants` — F1 functional pass: the coal-scaling UI, auto-
 * finding the coal plant. The doc's per-tile control room
 * (`/plants/:tileId`, §10.4) with hydrogen source/color and the nuclear tier
 * badge is F7 scope.
 */
@Component({
  selector: 'app-plants-page',
  standalone: true,
  imports: [NavbarComponent, FactoryDashboardComponent],
  template: `
    <app-navbar></app-navbar>
    <app-factory-dashboard></app-factory-dashboard>
  `,
})
export class PlantsPageComponent {
}
