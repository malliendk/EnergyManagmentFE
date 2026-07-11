import {Injectable, inject} from '@angular/core';
import {Observable} from 'rxjs';
import {SavesApi} from '../core/api/saves.api';
import {GamesApi} from '../core/api/games.api';
import {GameDTO} from '../dtos/gameDTO';
import {RawSaveSummaryDTO} from '../core/api/api-types';
import {GameStore} from '../core/state/game.store';

/** Thin facade over `/api/saves` + `/api/games/{id}/saves`. */
@Injectable({
  providedIn: 'root'
})
export class SaveGameService {

  private readonly savesApi = inject(SavesApi);
  private readonly gamesApi = inject(GamesApi);
  private readonly gameStore = inject(GameStore);

  findAllSavedGames(): Observable<RawSaveSummaryDTO[]> {
    return this.savesApi.list();
  }

  /** Loads a save and applies it to GameStore, returning the enriched GameDTO. */
  retrieveSaveGame(saveId: string): Observable<GameDTO> {
    return new Observable<GameDTO>(subscriber => {
      this.savesApi.load(saveId).subscribe({
        next: raw => {
          subscriber.next(this.gameStore.applyRaw(raw));
          subscriber.complete();
        },
        error: err => subscriber.error(err),
      });
    });
  }

  save(gameId: string, name: string) {
    return this.gamesApi.save(gameId, {name});
  }
}
