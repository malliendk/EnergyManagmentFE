import {Injectable} from '@angular/core';
import {Tile} from '../dtos/tile';
import {BuildingInGame} from '../dtos/buildingInGame';
import {BehaviorSubject} from 'rxjs';
import {ColorService} from './color.service';

/**
 * Selection state for the map: the clicked parcel, and the in-game building
 * on it (if any) shown in the build-menu's detail panel. Local UI state only
 * — no HTTP (the old `/adjacency-sets` lookup this service used to own is
 * gone; the backend has no such endpoint, and nothing consumed it besides
 * this dead code path).
 */
@Injectable({
  providedIn: 'root'
})
export class TileService {

  private tileSubject = new BehaviorSubject<Tile | undefined>(undefined)
  public tile$ = this.tileSubject.asObservable()

  private selectedBuildingSubject = new BehaviorSubject<BuildingInGame | undefined>(undefined);
  public selectedBuilding$ = this.selectedBuildingSubject.asObservable();

  constructor(private colorService: ColorService) {
  }

  setTile(tile: Tile | undefined): void {
    this.tileSubject.next(tile);
  }

  setSelectedBuilding(building: BuildingInGame | undefined): void {
    this.selectedBuildingSubject.next(building);
  }

  setTileColor(tile: Tile): string {
    const baseColor: string = this.colorService.setTileColor(tile)
    const hasBuildingColor: string = this.colorService.setColorHasBuilding(tile);
    const hasPowerLineColor: string = this.colorService.setPowerLinesColor(tile)
    return [baseColor, hasBuildingColor, hasPowerLineColor]
      .filter(className => className.trim() !== '')
      .join(' ');
  }
}
