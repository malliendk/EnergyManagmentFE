export interface BuildingDTO {

  id: number;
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
