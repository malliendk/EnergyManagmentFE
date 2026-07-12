import {Component, OnInit, inject} from '@angular/core';
import {CommonModule, CurrencyPipe} from "@angular/common";
import {ActivatedRoute, Router} from '@angular/router';
import {GameDTO} from "../../dtos/gameDTO";
import {Subscription} from "rxjs";
import {GameStore} from "../../core/state/game.store";
import {RoadBonusService} from "../../services/road-bonus.service";

/**
 * The petite summary of the game state, always visible. Used to switch
 * between dashboards via `@Output` + `dashboardType` string flags on the old
 * `AppComponent`; now navigates the real router (FRONTEND_ARCHITECTURE.md
 * §3/§10.1 — "the navbar is the town hall's executive summary, by
 * construction"). Full navbar-stat deep-links (funds→Overview tab etc.) are
 * F7 polish; F1 wires the three top-level destinations.
 */
@Component({
    selector: 'app-navbar',
    templateUrl: './navbar.component.html',
    styleUrls: ['./navbar.component.css'],
    standalone: true,
    imports : [CommonModule, CurrencyPipe]
})
export class NavbarComponent implements OnInit {

  private gameDTOSubscription = new Subscription()
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  gameDTO!: GameDTO;

  /** extra income from buildings connected to the street network */
  readonly roadBonus = inject(RoadBonusService).totals;

  constructor(private gameStore: GameStore) {}

  ngOnInit() {
    this.gameDTOSubscription.add(
      this.gameStore.gameDTO$
        .subscribe(gameDTO => this.gameDTO = gameDTO!)
    )
  }

  private get gameId(): string {
    return this.gameDTO?.gameId ?? this.route.snapshot.paramMap.get('gameId') ?? '';
  }

  goToCity() {
    this.router.navigate(['/game', this.gameId]);
  }

  goToTownHall() {
    this.router.navigate(['/game', this.gameId, 'townhall']);
  }

  goToPlants() {
    this.router.navigate(['/game', this.gameId, 'plants']);
  }

  goToResearch() {
    this.router.navigate(['/game', this.gameId, 'research']);
  }

  goToAchievements() {
    this.router.navigate(['/game', this.gameId, 'achievements']);
  }
}
