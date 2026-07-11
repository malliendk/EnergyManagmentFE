import {Injectable} from '@angular/core';
import {BehaviorSubject, Subject} from 'rxjs';
import {BuildingDTO} from '../dtos/buildingDTO';
import {Tile} from '../dtos/tile';
import {GameDTO} from '../dtos/gameDTO';
import {PurchaseService} from './purchase.service';
import {TileService} from './tile.service';
import {isValidPlacement} from './zoning';
import {POWER_LINE_ID} from '../constants/constants';
import {GameStore} from '../core/state/game.store';

/**
 * Holds the "armed" building (Purchase was clicked in the build menu) and
 * executes the placement when a map parcel is clicked. A successful placement
 * CONSUMES the hold — the building returns to merely selected in the menu and
 * Purchase must be clicked again for another copy. Esc / right-click cancels
 * the hold without placing.
 */
@Injectable({
  providedIn: 'root'
})
export class PlacementService {

  private armedSubject = new BehaviorSubject<BuildingDTO | undefined>(undefined);
  private errorSubject = new Subject<string>();
  private placedSubject = new Subject<Tile>();

  /** set when the armed building came from accepting a pending investor event (see EventComponent) */
  private armedEventId: number | null = null;

  armed$ = this.armedSubject.asObservable();
  error$ = this.errorSubject.asObservable();
  placed$ = this.placedSubject.asObservable();

  constructor(private purchaseService: PurchaseService,
              private tileService: TileService,
              private gameStore: GameStore) {
  }

  arm(building: BuildingDTO, eventId?: number) {
    this.armedEventId = eventId ?? null;
    this.armedSubject.next(building);
  }

  cancel() {
    this.armedEventId = null;
    this.armedSubject.next(undefined);
  }

  get armed(): BuildingDTO | undefined {
    return this.armedSubject.value;
  }

  /**
   * Zone + occupancy rule for placing `building` on `tile`. One uniform rule
   * for every category: the tile's zone must be in the building's allowed
   * zones (see zoning.ts). The power line is infrastructure, not a building:
   * it may be added to any tile that is not yet connected, occupied or not.
   */
  isValidOn(building: BuildingDTO, tile: Tile): boolean {
    if (building.id === POWER_LINE_ID) {
      return !tile.hasPowerLine;
    }
    if (tile.building || !tile.owned) {
      return false;
    }
    return isValidPlacement(building, tile);
  }

  /** Parcel ids the armed building may be placed on, for map highlighting. */
  validParcelIds(building: BuildingDTO, gameDTO: GameDTO): Set<number> {
    const valid = new Set<number>();
    for (const tile of gameDTO.tiles) {
      if (this.isValidOn(building, tile)) {
        valid.add(tile.id);
      }
    }
    return valid;
  }

  place(tile: Tile, gameDTO: GameDTO) {
    const building = this.armedSubject.value;
    if (!building) {
      return;
    }
    if (this.armedEventId !== null) {
      // accepting a pending investor event places its building in one call
      this.gameStore.acceptEvent(gameDTO.gameId, this.armedEventId, tile.id)
        .subscribe({
          next: updatedDTO => this.applyUpdate(updatedDTO, tile),
          error: err => this.errorSubject.next(err?.error?.message ?? 'Placement failed'),
        });
      return;
    }
    if (building.id === POWER_LINE_ID) {
      this.purchaseService.purchasePowerline(tile, gameDTO)
        .subscribe({
          next: updatedDTO => this.applyUpdate(updatedDTO, tile),
          error: err => this.errorSubject.next(err?.error?.message ?? 'Purchase failed'),
        });
    } else {
      this.purchaseService.purchaseBuilding(building, tile, gameDTO)
        .subscribe({
          next: updatedDTO => this.applyUpdate(updatedDTO, tile),
          error: err => this.errorSubject.next(err?.error?.message ?? 'Purchase failed'),
        });
    }
  }

  private applyUpdate(updatedDTO: GameDTO, tile: Tile) {
    // updatedDTO was already applied to GameStore by the purchase call itself
    // (GameStore.purchase*() calls applyRaw() internally) — just re-sync selection.
    // the placement is consumed — back to selected-in-menu, not armed
    this.armedEventId = null;
    this.armedSubject.next(undefined);
    const updatedTile = updatedDTO.tiles.find(candidate => candidate.id === tile.id);
    if (updatedTile) {
      this.placedSubject.next(updatedTile);
      this.tileService.setTile(updatedTile);
      this.tileService.setSelectedBuilding(updatedTile.building);
    }
  }
}
