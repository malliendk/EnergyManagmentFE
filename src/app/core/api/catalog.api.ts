import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {API_BASE_URL} from '../config/api-base-url';
import {RawBuildingDTO, RawSupervisorDTO} from './api-types';

/** `/api/catalog/*` — static game-content lookups (buildings, supervisors). */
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
}
