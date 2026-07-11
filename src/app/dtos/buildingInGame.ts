import {RawBuildingInGame} from '../core/api/api-types';

/**
 * A placed building, enriched by `GameStore` from the backend's
 * `RawBuildingInGame` ({instanceId, buildingId, solarPanels, productionScale})
 * joined against the catalog, so it reads like the old rich BuildingInGame
 * the branch's iso/walk/road-network code was written against. `id` is the
 * catalog building id (`buildingId`), matching `BuildingDTO.id`.
 */
export interface BuildingInGame {
  id: number;
  instanceId: number;
  tileId: number;
  category: string;
  color: string;
  canBePurchased: boolean;
  description: string;
  energyProduction: number;
  energyConsumption: number;
  environmentalScore: number;
  goldIncome: number;
  gridCapacity: number;
  housing: number;
  housingRequirement: number;
  imageUri: string;
  modelUrl: string;
  name: string;
  researchIncome: number;
  popularityCost: number;
  popularityIncome: number;
  price: number;
  /** current installed solar panel count on this instance */
  solarPanelAmount: number;
  solarPanelCapacity: number;
  /** production scale [0,1] for scalable plants (coal etc.) */
  productionScale: number;
  raw: RawBuildingInGame;
}
