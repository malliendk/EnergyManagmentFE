import {inject, Injectable, NgZone} from '@angular/core';
import {GamesApi} from './api/games.api';
import {GameStore} from './state/game.store';
import {RawGameDTO} from './api/api-types';

/**
 * Owns one `EventSource` per game (see FRONTEND_ARCHITECTURE.md §8). The
 * backend's `SseEmitter` (`GET /api/games/{id}/stream`) sends the updated
 * `GameDTO` as the default `message` event on every simulation tick; this
 * pushes it straight into `GameStore.applyRaw()`, wrapped in `NgZone.run`
 * so Angular's change detection picks up the update (the EventSource
 * callback runs outside Angular's zone).
 */
@Injectable({providedIn: 'root'})
export class SseService {

  private readonly api = inject(GamesApi);
  private readonly gameStore = inject(GameStore);
  private readonly zone = inject(NgZone);

  private eventSource: EventSource | null = null;
  private currentGameId: string | null = null;

  connect(gameId: string): void {
    if (this.currentGameId === gameId && this.eventSource) {
      return;
    }
    this.close();
    this.currentGameId = gameId;
    this.eventSource = new EventSource(this.api.streamUrl(gameId));
    // named events per BACKEND_ARCHITECTURE.md §3: game-update / game-over
    // both carry a full GameDTO snapshot. There is no separate `world-event`
    // SSE type to listen for: the backend's investor-event rework (see
    // EVENTS_AND_BALANCE_REVIEW.md a.1) made `GameDTO.pendingEvent` genuinely
    // stored/derived state, pushed on the ordinary game-update frame that
    // opens or clears an offer — so this listener set is already complete.
    this.eventSource.addEventListener('game-update', (event: MessageEvent) => this.handleMessage(event));
    this.eventSource.addEventListener('game-over', (event: MessageEvent) => this.handleMessage(event));
    this.eventSource.onerror = () => {
      // EventSource retries on its own; nothing to do until it succeeds or
      // the caller navigates away and calls close().
    };
  }

  private handleMessage(event: MessageEvent) {
    if (!event.data) {
      return;
    }
    try {
      const raw: RawGameDTO = JSON.parse(event.data);
      this.zone.run(() => this.gameStore.applyRaw(raw));
    } catch {
      // ignore malformed/keepalive frames
    }
  }

  close(): void {
    this.eventSource?.close();
    this.eventSource = null;
    this.currentGameId = null;
  }
}
