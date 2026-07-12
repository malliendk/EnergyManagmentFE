import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {API_BASE_URL} from '../config/api-base-url';
import {
  BuildingPurchaseRequest,
  CampaignRequest,
  CreateGameRequest,
  EventAcceptRequest,
  ExplorationRequest,
  InteractionRequest,
  LandPurchaseRequest,
  PerkRequest,
  PlantScalingRequest,
  PowerlinePurchaseRequest,
  RawCitizenDTO,
  RawGameDTO,
  SaveRequest,
  SolarPurchaseRequest,
  ZoningRequest,
} from './api-types';

/**
 * Thin typed wrapper around every `/api/games` endpoint. No state — the
 * `GameStore` is the only thing that remembers the current `GameDTO`; this
 * client just talks to the backend and hands raw DTOs back.
 */
@Injectable({providedIn: 'root'})
export class GamesApi {

  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);

  create(request: CreateGameRequest): Observable<RawGameDTO> {
    return this.http.post<RawGameDTO>(`${this.base}/games`, request);
  }

  get(gameId: string): Observable<RawGameDTO> {
    return this.http.get<RawGameDTO>(`${this.base}/games/${gameId}`);
  }

  streamUrl(gameId: string): string {
    return `${this.base}/games/${gameId}/stream`;
  }

  purchaseBuilding(gameId: string, request: BuildingPurchaseRequest): Observable<RawGameDTO> {
    return this.http.post<RawGameDTO>(`${this.base}/games/${gameId}/purchases/building`, request);
  }

  purchasePowerline(gameId: string, request: PowerlinePurchaseRequest): Observable<RawGameDTO> {
    return this.http.post<RawGameDTO>(`${this.base}/games/${gameId}/purchases/powerline`, request);
  }

  purchaseSolar(gameId: string, request: SolarPurchaseRequest): Observable<RawGameDTO> {
    return this.http.post<RawGameDTO>(`${this.base}/games/${gameId}/purchases/solar`, request);
  }

  buyLand(gameId: string, request: LandPurchaseRequest): Observable<RawGameDTO> {
    return this.http.post<RawGameDTO>(`${this.base}/games/${gameId}/land`, request);
  }

  rezone(gameId: string, request: ZoningRequest): Observable<RawGameDTO> {
    return this.http.post<RawGameDTO>(`${this.base}/games/${gameId}/zones`, request);
  }

  setPlantScaling(gameId: string, tileId: number, request: PlantScalingRequest): Observable<RawGameDTO> {
    return this.http.put<RawGameDTO>(`${this.base}/games/${gameId}/plants/${tileId}/scaling`, request);
  }

  spendPerk(gameId: string, request: PerkRequest): Observable<RawGameDTO> {
    return this.http.put<RawGameDTO>(`${this.base}/games/${gameId}/supervisor/perks`, request);
  }

  acceptEvent(gameId: string, eventId: number, request: EventAcceptRequest): Observable<RawGameDTO> {
    return this.http.post<RawGameDTO>(`${this.base}/games/${gameId}/events/${eventId}/accept`, request);
  }

  rejectEvent(gameId: string, eventId: number): Observable<RawGameDTO> {
    return this.http.post<RawGameDTO>(`${this.base}/games/${gameId}/events/${eventId}/reject`, {});
  }

  startResearch(gameId: string, techId: string): Observable<RawGameDTO> {
    return this.http.post<RawGameDTO>(`${this.base}/games/${gameId}/research/${techId}`, {});
  }

  explore(gameId: string, request: ExplorationRequest): Observable<RawGameDTO> {
    return this.http.post<RawGameDTO>(`${this.base}/games/${gameId}/exploration`, request);
  }

  campaign(gameId: string, request: CampaignRequest): Observable<RawGameDTO> {
    return this.http.post<RawGameDTO>(`${this.base}/games/${gameId}/campaigns`, request);
  }

  interact(gameId: string, request: InteractionRequest): Observable<RawGameDTO> {
    return this.http.post<RawGameDTO>(`${this.base}/games/${gameId}/interactions`, request);
  }

  citizen(gameId: string, seed: string): Observable<RawCitizenDTO> {
    return this.http.get<RawCitizenDTO>(`${this.base}/games/${gameId}/citizens/${seed}`);
  }

  save(gameId: string, request: SaveRequest): Observable<unknown> {
    return this.http.post(`${this.base}/games/${gameId}/saves`, request);
  }
}
