export interface BuildingDTO {

  id: number;
  /**
   * Zone types this building may be placed on. Backend-driven placement rule;
   * while the backend does not send it yet, the frontend derives a fallback
   * from the category table in services/zoning.ts.
   */
  allowedZoneTypes?: string[];
  canBePurchased: boolean;
  category: string;
  color: string;
  description: string;
  energyConsumption: number;
  energyProduction: number;
  environmentalScore: number;
  goldIncome: number;
  gridCapacity: number;
  housing: number;
  housingRequirement: number;
  imageUri: string;
  modelUrl: string;
  name: string;
  popularityCost: number;
  popularityIncome: number;
  price: number;
  researchIncome: number;
  solarPanelAmount: number
  solarPanelCapacity: number;
}
