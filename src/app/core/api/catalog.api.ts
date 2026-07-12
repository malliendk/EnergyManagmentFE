import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {API_BASE_URL} from '../config/api-base-url';
import {RawAchievementDTO, RawBuildingDTO, RawSupervisorDTO, RawTechDTO} from './api-types';

/** `/api/catalog/*` — static game-content lookups (buildings, supervisors, techs, achievements). */
@Injectable({providedIn: 'root'})
export class CatalogApi {

  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);

  buildings(): Observable<RawBuildingDTO[]> {
    return this.http.get<RawBuildingDTO[]>(`${this.base}/catalog/buildings`);
  }

  supervisors(): Observable<RawSupervisorDTO[]> {
    return this.http.get<RawSupervisorDTO[]>(`${this.base}/catalog/supervisors`);
  }

  techs(): Observable<RawTechDTO[]> {
    return this.http.get<RawTechDTO[]>(`${this.base}/catalog/techs`);
  }

  achievements(): Observable<RawAchievementDTO[]> {
    return this.http.get<RawAchievementDTO[]>(`${this.base}/catalog/achievements`);
  }
}
