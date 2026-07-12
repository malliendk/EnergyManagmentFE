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

/**
 * The random-investor-event modal. Was entirely dark before F1 (per
 * FRONTEND_INVENTORY.md §5: "the SSE subscription that would deliver events
 * is entirely commented out") — now driven by `GameDTO.pendingEvent`, which
 * arrives on every `game-update` SSE tick. There is no dedicated grid picker
 * any more (the old `<app-grid>` is superseded by the iso map); Accept arms
 * the offered building in `PlacementService` exactly like an ordinary
 * purchase, so the player places it with the normal click-to-place flow on
 * the map instead of a separate in-modal grid.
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

  gameDTO?: GameDTO;
  event: RawPendingEvent | null = null;
  eventBuilding?: BuildingDTO;
  /** true once Accept armed the building for map placement — hides the modal so the map is clickable */
  armedForEvent = false;

  errorMessage: string | undefined;
  modalCustomWidth: string = 'width-80';
  showNoGridCapacityModal: boolean = false;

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
        }
      }));
  }

  ngOnDestroy() {
    this.subscription.unsubscribe();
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
      .subscribe({error: err => this.errorMessage = err?.error?.message});
  }

  toggleGridCapacityModal() {
    this.showNoGridCapacityModal = !this.showNoGridCapacityModal;
  }

  cancelEvent() {
    this.rejectEvent();
  }
}
