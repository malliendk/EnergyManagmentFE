import {Component, OnInit} from '@angular/core';
import {CommonModule, CurrencyPipe} from "@angular/common";
import {FormsModule} from "@angular/forms";
import {GameStore} from "../core/state/game.store";
import {GameDTO} from "../dtos/gameDTO";
import {Subscription} from "rxjs";
import {BuildingInGame} from "../dtos/buildingInGame";
import {Tile} from "../dtos/tile";
import {COAL_PLANT_ID} from "../constants/constants";

@Component({
  selector: 'app-factory-dashboard',
  templateUrl: './factory-dashboard.component.html',
  styleUrls: ['./factory-dashboard.component.css'],
  standalone: true,
  imports: [CommonModule,
    FormsModule,
    CurrencyPipe]
})
export class FactoryDashboardComponent implements OnInit {

  private subscription = new Subscription()

  gameDTO!: GameDTO
  coalPlant!: BuildingInGame
  private coalTileId!: number

  cells: boolean[] = new Array(70)
  scoreCells: boolean[] = new Array(70)

  minimumProduction: number = 0;
  /** the plant's catalog max output — was hardcoded to 5000, now the real BuildingStats.energyProduction */
  maximumProduction: number = 1;
  sliderStepValue: number = 1;
  scalingCost: number = 0;
  secondaryImagesURL = 'assets/photos/coal-plant-inside-cut.jpg';
  errorMessage = ''

  constructor(private gameStore: GameStore) {
  }

  ngOnInit(): void {
    this.addGameDTOSubscription()
  }

  addGameDTOSubscription() {
    this.subscription.add(
      this.gameStore.gameDTO$.subscribe(
        gameDTO => {
          if (!gameDTO) {
            return;
          }
          this.gameDTO = gameDTO
          this.findCoalPlant()
        }
      )
    )
  }

  findCoalPlant() {
    const coalPlantTile: Tile | undefined = this.gameDTO.tiles
      .find(tile => tile.building?.id === COAL_PLANT_ID);
    if (!coalPlantTile?.building) {
      return;
    }
    this.coalTileId = coalPlantTile.id;
    // energyProduction on the enriched BuildingInGame is the catalog MAX;
    // the plant's CURRENT output is productionScale (0..1) of that max.
    this.maximumProduction = coalPlantTile.building.energyProduction || 1;
    this.coalPlant = {
      ...coalPlantTile.building,
      energyProduction: Math.round(coalPlantTile.building.productionScale * this.maximumProduction),
      imageUri: this.secondaryImagesURL,
    };
    this.calculateScore();
    this.toggleProductionCells()
    this.toggleScoreCells()
  }

  /** The backend computes the real scaling cost; this posts the desired absolute output. */
  scaleProduction(gameDTO: GameDTO) {
    this.gameStore.setPlantScaling(gameDTO.gameId, this.coalTileId, {production: this.coalPlant.energyProduction})
      .subscribe({
        next: () => this.scalingCost = 0,
        error: err => this.errorMessage = err?.error?.message ?? 'Scaling failed',
      })
  }

  recalculate() {
    this.calculateScore();
    this.toggleProductionCells()
    this.toggleScoreCells()
  }

  private toggleProductionCells() {
    const totalCells = this.cells.length;
    const productionPercentage = this.coalPlant.energyProduction / this.maximumProduction;
    const cellsToActivate = Math.round(productionPercentage * totalCells);
    this.cells.fill(false);
    for (let i = 0; i < cellsToActivate; i++) {
      this.cells[i] = true;
    }
  }

  private toggleScoreCells() {
    const totalCells = this.scoreCells.length;
    const scorePercentage = this.coalPlant.environmentalScore / this.maximumProduction;
    const cellsToActivate = Math.round(scorePercentage * totalCells);
    this.scoreCells.fill(false);
    for (let i = 0; i < cellsToActivate; i++) {
      const index = totalCells - 1 - i;
      if (index >= 0) {
        this.scoreCells[index] = true;
      }
    }
  }

  setColor(cell: boolean): string {
    return cell ? 'green' : 'gray'
  }

  /** Illustrative only (scaling down = cleaner) — the city's real climate score is GameDTO.environmentalScore. */
  private calculateScore() {
    this.coalPlant.environmentalScore = this.maximumProduction - this.coalPlant.energyProduction;
  }
}
