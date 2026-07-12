import {Component, OnDestroy, OnInit} from '@angular/core';
import {CurrencyPipe} from '@angular/common';
import {Subscription} from "rxjs";
import {ModalComponent} from "../../components/modal/modal.component";
import {BuildingInfoComponent} from "../../building-info/building-info.component";
import {GameDTO} from "../../dtos/gameDTO";
import {BuildingDTO} from "../../dtos/buildingDTO";
import {GameStore} from "../../core/state/game.store";
import {CatalogStore} from "../../core/state/catalog.store";
import {PlacementService} from "../../services/placement.service";
import {RawPendingEvent} from "../../core/api/api-types";

/** Offer lifetime by difficulty, in income ticks — mirrors `Factors.eventPacing()` on the
 *  backend (EVENTS_AND_BALANCE_REVIEW.md §d). Not exposed to the FE as a catalog value, so it
 *  is duplicated here purely to size the countdown; if the backend table changes this goes stale
 *  (cosmetic only — worst case the countdown starts from the wrong budget). */
const OFFER_LIFETIME_TICKS: Record<string, number> = {EASY: 5, MEDIUM: 3, HARD: 2};
const INCOME_TICK_SECONDS = 60;

/**
 * The random-investor-event modal, driven by `GameDTO.pendingEvent` — now genuinely populated
 * by the backend's investor-event rework (EVENTS_AND_BALANCE_REVIEW.md a.1: the offer is stored
 * state, not a drawn-then-forgotten transient). There is no dedicated grid picker any more (the
 * old `<app-grid>` is superseded by the iso map); Accept arms the offered building in
 * `PlacementService` exactly like an ordinary purchase, so the player places it with the normal
 * click-to-place flow on the map instead of a separate in-modal grid. If that placement fails
 * validation (bad tile, insufficient funds, grid capacity), the backend leaves the offer open —
 * `PlacementService.place()` does not clear the armed state on error, so the player can simply
 * try another tile; the failure surfaces through the build panel's shared validation-error modal
 * (the same path an ordinary purchase failure uses).
 */
@Component({
  selector: 'app-event',
  templateUrl: './event.component.html',
  styleUrl: './event.component.css',
  standalone: true,
  imports: [
    ModalComponent,
    BuildingInfoComponent,
    CurrencyPipe,
  ]
})
export class EventComponent implements OnInit, OnDestroy {

  private subscription = new Subscription();
  private countdownHandle: ReturnType<typeof setInterval> | null = null;
  private offerFirstSeenAt: number | null = null;
  private offerFirstSeenEventId: number | null = null;

  gameDTO?: GameDTO;
  event: RawPendingEvent | null = null;
  eventBuilding?: BuildingDTO;
  /** true once Accept armed the building for map placement — hides the modal so the map is clickable */
  armedForEvent = false;

  /** Approximate "expires in mm:ss", or null while no offer is open. See `startCountdown()` for
   *  why this is an estimate rather than an exact reading of `PendingEvent.expiresAtTick`. */
  remainingLabel: string | null = null;

  errorMessage: string | undefined;
  modalCustomWidth: string = 'width-80';
  showErrorModal: boolean = false;

  constructor(private gameStore: GameStore,
              private catalog: CatalogStore,
              private placementService: PlacementService) {
  }

  ngOnInit() {
    this.subscription.add(
      this.gameStore.gameDTO$.subscribe(gameDTO => {
        this.gameDTO = gameDTO;
        this.event = gameDTO?.pendingEvent ?? null;
        this.eventBuilding = this.event ? this.catalog.byId(this.event.buildingId ?? -1) : undefined;
        if (!this.event) {
          this.armedForEvent = false;
          this.showErrorModal = false;
          this.errorMessage = undefined;
          this.stopCountdown();
          return;
        }
        if (this.event.eventId !== this.offerFirstSeenEventId) {
          // a new offer opened (or this is the first game-update carrying one) — reset the
          // error state from any previous offer and (re)start its countdown budget.
          this.offerFirstSeenEventId = this.event.eventId ?? null;
          this.showErrorModal = false;
          this.errorMessage = undefined;
          this.startCountdown(gameDTO?.difficulty);
        }
      }));
  }

  ngOnDestroy() {
    this.subscription.unsubscribe();
    this.stopCountdown();
  }

  /**
   * Arms the offered building for the normal map placement flow — the modal
   * closes (event turns falsy once armed hides it, see template) and the
   * player clicks a parcel; `PlacementService.place()` then calls
   * `POST /events/{eventId}/accept` with that tile in one step (the backend
   * places the building and clears the pending event together).
   */
  acceptEvent() {
    if (this.eventBuilding && this.event?.eventId != null) {
      this.placementService.arm(this.eventBuilding, this.event.eventId);
      this.armedForEvent = true;
    }
  }

  rejectEvent() {
    if (!this.gameDTO || this.event?.eventId == null) {
      return;
    }
    this.gameStore.rejectEvent(this.gameDTO.gameId, this.event.eventId)
      .subscribe({
        error: err => {
          this.errorMessage = err?.error?.message ?? 'Could not reject this offer.';
          this.showErrorModal = true;
        },
      });
  }

  closeErrorModal() {
    this.showErrorModal = false;
  }

  cancelEvent() {
    this.rejectEvent();
  }

  /**
   * `PendingEvent.expiresAtTick` is an absolute backend tick, but the backend does not expose
   * the game's *current* tick anywhere in `GameDTO` (confirmed: no field on `GameDTO`, `Clock`,
   * or any nested object carries it — `game.getTick()` is internal-only). So an exact
   * "expires in N ticks" countdown isn't computable client-side. This renders a best-effort
   * approximation instead: assume the game-update that first carried this offer arrived at (or
   * very near) the tick it opened on, and count down from that offer's full lifetime budget for
   * the game's difficulty (mirrors `Factors.eventPacing()`, defaulting to MEDIUM). A page
   * reload or SSE reconnect mid-offer will restart the countdown from the full budget, which
   * can overstate the true remaining time — acceptable for a "hurry up" cue, not exact enough
   * for anything the game logic depends on (the backend's own expiry check is authoritative).
   */
  private startCountdown(difficulty: GameDTO['difficulty']) {
    this.clearCountdownInterval();
    this.offerFirstSeenAt = Date.now();
    const budgetSeconds = (OFFER_LIFETIME_TICKS[difficulty ?? 'MEDIUM'] ?? OFFER_LIFETIME_TICKS['MEDIUM']) * INCOME_TICK_SECONDS;
    const tick = () => {
      const elapsed = this.offerFirstSeenAt ? (Date.now() - this.offerFirstSeenAt) / 1000 : 0;
      const remaining = Math.max(0, Math.round(budgetSeconds - elapsed));
      this.remainingLabel = this.formatSeconds(remaining);
    };
    tick();
    this.countdownHandle = setInterval(tick, 1000);
  }

  /** Full reset — event cleared, no offer open. */
  private stopCountdown() {
    this.clearCountdownInterval();
    this.offerFirstSeenAt = null;
    this.offerFirstSeenEventId = null;
    this.remainingLabel = null;
  }

  private clearCountdownInterval() {
    if (this.countdownHandle != null) {
      clearInterval(this.countdownHandle);
      this.countdownHandle = null;
    }
  }

  private formatSeconds(totalSeconds: number): string {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }
}
