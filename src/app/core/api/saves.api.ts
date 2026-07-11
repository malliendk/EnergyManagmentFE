import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {API_BASE_URL} from '../config/api-base-url';
import {RawGameDTO, RawSaveSummaryDTO} from './api-types';

/** `/api/saves` — the save/load menu. */
@Injectable({providedIn: 'root'})
export class SavesApi {

  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);

  list(): Observable<RawSaveSummaryDTO[]> {
    return this.http.get<RawSaveSummaryDTO[]>(`${this.base}/saves`);
  }

  load(saveId: string): Observable<RawGameDTO> {
    return this.http.post<RawGameDTO>(`${this.base}/saves/${saveId}/load`, {});
  }
}
