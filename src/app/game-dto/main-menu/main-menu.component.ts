import {Component, OnInit, inject} from '@angular/core';
import {Router} from '@angular/router';
import {DatePipe} from '@angular/common';
import {SaveGameService} from "../../services/save-game.service";
import {GameStore} from "../../core/state/game.store";
import {ModalComponent} from "../../components/modal/modal.component";
import {RawSaveSummaryDTO} from "../../core/api/api-types";
import {FormsModule} from "@angular/forms";

/** The `/menu` route: new game, save, load. */
@Component({
  selector: 'app-main-menu',
  imports: [
    ModalComponent,
    FormsModule,
    DatePipe,
  ],
  templateUrl: './main-menu.component.html',
  standalone: true,
  styleUrl: './main-menu.component.css'
})
export class MainMenuComponent implements OnInit {

  private readonly router = inject(Router);
  private readonly gameStore = inject(GameStore);

  saveGames: RawSaveSummaryDTO[] = [];
  gameNameInput: string = '';

  isLoadGame: boolean = false;
  isSaveToggled: boolean = false;
  errorMessage = '';

  constructor(private saveGameService: SaveGameService) {
  }

  ngOnInit() {
  }

  newGame() {
    this.router.navigate(['/']);
  }

  loadGame(saveId: string) {
    this.saveGameService.retrieveSaveGame(saveId).subscribe({
      next: gameDTO => this.router.navigate(['/game', gameDTO.gameId]),
      error: err => this.errorMessage = err?.error?.message ?? 'Failed to load game',
    });
  }

  saveGame() {
    const gameId = this.gameStore.getGameDTO()?.gameId;
    if (!gameId || !this.gameNameInput.trim()) {
      return;
    }
    this.saveGameService.save(gameId, this.gameNameInput).subscribe({
      next: () => {
        this.isSaveToggled = false;
        this.gameNameInput = '';
        this.getSavedGames();
      },
      error: err => this.errorMessage = err?.error?.message ?? 'Failed to save game',
    });
  }

  getSavedGames() {
    this.saveGameService.findAllSavedGames()
      .subscribe((savedGames: RawSaveSummaryDTO[]) => this.saveGames = savedGames)
  }

  toggleLoadGame() {
    this.isLoadGame = !this.isLoadGame;
    if (this.isLoadGame) {
      this.getSavedGames();
    }
  }

  toggleSave() {
    this.isSaveToggled = !this.isSaveToggled;
  }
}
