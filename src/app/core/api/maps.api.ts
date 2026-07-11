import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {API_BASE_URL} from '../config/api-base-url';
import {RawMapDTO, RawMapSummaryDTO} from './api-types';

/** `/api/maps` — map catalog for the start flow's map picker. */
@Injectable({providedIn: 'root'})
export class MapsApi {

  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);

  list(): Observable<RawMapSummaryDTO[]> {
    return this.http.get<RawMapSummaryDTO[]>(`${this.base}/maps`);
  }

  get(mapId: string): Observable<RawMapDTO> {
    return this.http.get<RawMapDTO>(`${this.base}/maps/${mapId}`);
  }
}
