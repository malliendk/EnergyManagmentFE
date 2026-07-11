import {Injectable} from '@angular/core';
import {Tile} from "../dtos/tile";
import {
  ZONE_COMMERCIAL,
  ZONE_HOUSING,
  ZONE_POWER_PLANT,
} from "../constants/constants";
import {BuildingDTO} from "../dtos/buildingDTO";

@Injectable({
  providedIn: 'root'
})
export class ColorService {

  tileColorCommercial: string = 'commercial-color'
  tileColorFields: string = 'green'
  tileColorCoal: string = 'black'
  tileColorWater: string = 'blue'
  tileColorHousing: string = 'housing-color'
  tileColorEnergyTransport: string = 'energy-transport-color'
  tileColorHasBuilding: string = 'has-building'
  tileColorHasPowerLine: string = 'has-power-line'

  constructor() { }

  getTimeOfDayColor(timeOfDay: string): string {
    switch (timeOfDay) {
      case 'morning':
        return 'morning transition'
      case 'afternoon':
        return 'afternoon transition'
      case 'evening':
        return 'evening transition'
      case 'night':
        return 'night transition'
      default:
        return ''
    }
  }

  getWeatherColor(weatherType: string, timeOfDay: string): string {
    switch (weatherType) {
      case 'sunny':
        return `${timeOfDay} transition`;
      case 'afternoon':
        return 'afternoon transition';
      case 'evening':
        return 'evening transition';
      case 'night':
        return 'night transition';
      default:
        return '';
    }
  }

  setTileColor(tile: Tile): string {
    if (tile.terrain === 'WATER') {
      return this.tileColorWater;
    }
    switch (tile.zone) {
      case ZONE_COMMERCIAL:
        return this.tileColorCommercial;
      case ZONE_HOUSING:
        return this.tileColorHousing;
      case ZONE_POWER_PLANT:
        return this.tileColorCoal;
      default:
        return this.tileColorFields;
    }
  }

  setColorHasBuilding(tile: Tile): string {
    return tile.building ? this.tileColorHasBuilding : '';
  }

  setPowerLinesColor(tile: Tile): string {
    return tile.hasPowerLine ? this.tileColorHasPowerLine : '';
  }

  setSelectedTile(tile: Tile, tileId: number): string {
    return tile!.id === tileId ? 'tile-selected' : '';
  }

  setBuildingSelected(building: BuildingDTO, classBuilding: BuildingDTO): string {
    return building === classBuilding ? 'building-selected' : ''
  }

  toggleSelectedBuilding(building: BuildingDTO, buildingId: number) {
    return building.id === buildingId ? 'building-selected' : '';
  }

}
