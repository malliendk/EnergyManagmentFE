import {inject} from '@angular/core';
import {CanActivateFn, Router} from '@angular/router';
import {catchError, map, Observable, of, switchMap} from 'rxjs';
import {GameStore} from '../state/game.store';
import {CatalogStore} from '../state/catalog.store';
import {SseService} from '../sse.service';

/**
 * Guard for `/game/:gameId` and its children (FRONTEND_ARCHITECTURE.md §3:
 * "Guard: /game/:id resolves the game or redirects to /"). Ensures the
 * catalog is loaded (needed to enrich the GameDTO — see GameStore's header
 * comment), fetches the game, and opens its SSE stream. Redirects to `/`
 * (the start flow) on any failure — e.g. an unknown/expired gameId.
 */
export const gameGuard: CanActivateFn = (route) => {
  const gameStore = inject(GameStore);
  const catalogStore = inject(CatalogStore);
  const sse = inject(SseService);
  const router = inject(Router);

  const gameId = route.paramMap.get('gameId');
  if (!gameId) {
    return of(router.createUrlTree(['/']));
  }

  const catalog$: Observable<unknown> = catalogStore.buildings().length > 0
    ? of(null)
    : catalogStore.loadBuildings();

  return catalog$.pipe(
    switchMap(() => gameStore.refresh(gameId)),
    map(() => {
      sse.connect(gameId);
      return true;
    }),
    catchError(() => of(router.createUrlTree(['/']))),
  );
};
