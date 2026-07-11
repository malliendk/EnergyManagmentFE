import {Component, Input} from '@angular/core';
import {CommonModule, CurrencyPipe} from "@angular/common";
import {GameDTO} from "../../dtos/gameDTO";

/**
 * `/game/:id/townhall` — F1 functional pass only (§10.3's full tab layout
 * with buildings registry / districts / campaigns / achievements is F7).
 * Everything here is `GameDTO` truth, no client-side math, so it can never
 * disagree with the navbar (§10.1's "by construction" rule already applies).
 */
@Component({
    selector: 'app-townhall-dashboard',
    templateUrl: './town-hall-dashboard.component.html',
    styleUrls: ['./town-hall-dashboard.component.css'],
    standalone: true,
  imports: [CommonModule, CurrencyPipe]
})
export class TownHallDashboardComponent {

  @Input() gameDTO!: GameDTO;
}
