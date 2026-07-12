import {RawBuildingDTO} from '../core/api/api-types';

/**
 * Catalog building, enriched by `CatalogStore` from the backend's
 * `RawBuildingDTO` (id/name/category/placement/lightProfile/stats) so the
 * branch's existing rendering/build-menu code — written against a flatter
 * shape — keeps working unchanged. `raw` carries the untouched backend DTO
 * for anything that needs `placement`/`stats`/`lightProfile` directly.
 */
export interface BuildingDTO {
  id: number;
  name: string;
  category: string;
  description: string;
  /** zones this building may be placed on ("ANY" = every zone) — from placement.zones */
  allowedZoneTypes: string[];
  canBePurchased: boolean;
  /** catalog tech id gating this building (e.g. the Laboratory requires "engineering-basics"), or undefined if ungated. */
  requiresTech?: string;
  color: string;
  imageUri: string;
  modelUrl: string;
  price: number;
  energyProduction: number;
  energyConsumption: number;
  environmentalScore: number;
  goldIncome: number;
  gridCapacity: number;
  housing: number;
  housingRequirement: number;
  popularityCost: number;
  popularityIncome: number;
  researchIncome: number;
  solarPanelAmount: number;
  solarPanelCapacity: number;
  raw: RawBuildingDTO;
}
