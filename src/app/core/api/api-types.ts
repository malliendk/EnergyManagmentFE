import {components} from './schema';

/**
 * Convenience aliases onto the generated OpenAPI component schemas
 * (`schema.ts`, produced by `npm run gen:api` against the live backend's
 * `/v3/api-docs`). Import types from here (or from `dtos/*`, which re-export
 * the ones the rendering code uses) instead of poking at `schema.ts`
 * directly, so a regenerated schema only needs fixing in one place.
 */
export type RawGameDTO = components['schemas']['GameDTO'];
export type RawTile = components['schemas']['Tile'];
export type RawBuildingInGame = components['schemas']['BuildingInGame'];
export type RawBuildingDTO = components['schemas']['BuildingDTO'];
export type RawDistrict = components['schemas']['District'];
export type RawEnergy = components['schemas']['Energy'];
export type RawPopulation = components['schemas']['Population'];
export type RawResources = components['schemas']['Resources'];
export type RawIncomes = components['schemas']['Incomes'];
export type RawIncomeBreakdownEntry = components['schemas']['IncomeBreakdownEntry'];
export type RawClock = components['schemas']['Clock'];
export type RawPendingEvent = components['schemas']['PendingEvent'];
export type RawActiveModifier = components['schemas']['ActiveModifier'];
export type RawSupervisorDTO = components['schemas']['SupervisorDTO'];
export type RawMapDTO = components['schemas']['MapDTO'];
export type RawMapSummaryDTO = components['schemas']['MapSummaryDTO'];
export type RawSaveSummaryDTO = components['schemas']['SaveSummaryDTO'];
export type RawCitizenDTO = components['schemas']['CitizenDTO'];
export type RawBuildingStats = components['schemas']['BuildingStats'];
export type RawPlacement = components['schemas']['Placement'];
export type RawTechDTO = components['schemas']['TechDTO'];
export type RawAchievementDTO = components['schemas']['AchievementDTO'];
export type RawResearchDTO = components['schemas']['ResearchDTO'];
export type RawActiveResearch = components['schemas']['ActiveResearch'];

export type CreateGameRequest = components['schemas']['CreateGameRequest'];
export type BuildingPurchaseRequest = components['schemas']['BuildingPurchaseRequest'];
export type PowerlinePurchaseRequest = components['schemas']['PowerlinePurchaseRequest'];
export type SolarPurchaseRequest = components['schemas']['SolarPurchaseRequest'];
export type LandPurchaseRequest = components['schemas']['LandPurchaseRequest'];
export type ZoningRequest = components['schemas']['ZoningRequest'];
export type PlantScalingRequest = components['schemas']['PlantScalingRequest'];
export type PerkRequest = components['schemas']['PerkRequest'];
export type CampaignRequest = components['schemas']['CampaignRequest'];
export type InteractionRequest = components['schemas']['InteractionRequest'];
export type ExplorationRequest = components['schemas']['ExplorationRequest'];
export type EventAcceptRequest = components['schemas']['EventAcceptRequest'];
export type SaveRequest = components['schemas']['SaveRequest'];
