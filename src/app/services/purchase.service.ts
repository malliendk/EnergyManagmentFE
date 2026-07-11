import {Injectable, inject} from '@angular/core';
import {Observable} from 'rxjs';
import {GameDTO} from '../dtos/gameDTO';
import {BuildingDTO} from '../dtos/buildingDTO';
import {BuildingInGame} from '../dtos/buildingInGame';
import {Tile} from '../dtos/tile';
import {GameStore} from '../core/state/game.store';

/**
 * Thin facade over `GameStore`'s purchase calls, kept so `PlacementService`
 * and `build-menu` — written against the branch's original
 * `(building, tile, gameDTO)` call shape — need no further changes beyond
 * injecting this instead of the old URL-hardcoding service.
 */
@Injectable({
  providedIn: 'root'
})
export class PurchaseService {

  private readonly gameStore = inject(GameStore);

  purchaseBuilding(building: BuildingDTO, tile: Tile, gameDTO: GameDTO): Observable<GameDTO> {
    return this.gameStore.purchaseBuilding(gameDTO.gameId, {buildingId: building.id, tileId: tile.id});
  }

  purchasePowerline(tile: Tile, gameDTO: GameDTO): Observable<GameDTO> {
    return this.gameStore.purchasePowerline(gameDTO.gameId, {tileId: tile.id});
  }

  purchaseSolarPanels(panels: number, building: BuildingInGame, gameDTO: GameDTO): Observable<GameDTO> {
    return this.gameStore.purchaseSolar(gameDTO.gameId, {tileId: building.tileId, panels});
  }
}
