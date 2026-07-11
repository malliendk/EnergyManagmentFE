import {InjectionToken} from '@angular/core';
import {environment} from '../../../environments/environment';

/**
 * The single source of the backend origin. Every `core/api/*.api.ts` client
 * reads this token instead of hard-coding `http://localhost:8080` — see
 * FRONTEND_ARCHITECTURE.md §3 ("Delete every hard-coded http://localhost:8080").
 */
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => environment.apiBaseUrl,
});
