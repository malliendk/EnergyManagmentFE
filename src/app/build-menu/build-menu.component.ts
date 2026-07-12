import {Component, HostBinding, OnDestroy, OnInit} from '@angular/core';
import {CurrencyPipe, NgClass} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {Subscription} from 'rxjs';
import {BuildingDTO} from '../dtos/buildingDTO';
import {BuildingInGame} from '../dtos/buildingInGame';
import {GameDTO} from '../dtos/gameDTO';
import {Tile} from '../dtos/tile';
import {CatalogStore} from '../core/state/catalog.store';
import {GameStore} from '../core/state/game.store';
import {TileService} from '../services/tile.service';
import {PlacementService} from '../services/placement.service';
import {PurchaseService} from '../services/purchase.service';
import {ColorService} from '../services/color.service';
import {RoadBonus, RoadBonusService} from '../services/road-bonus.service';
import {BuildingInfoComponent} from '../building-info/building-info.component';
import {ModalComponent} from '../components/modal/modal.component';
import {
  CATEGORY_CITY_HIGHLIGHT,
  CATEGORY_COMMERCIAL,
  CATEGORY_ENERGY_PRODUCTION,
  CATEGORY_GRID_ASSET,
  CATEGORY_HOUSING,
  CATEGORY_POWER_PLANT,
  CATEGORY_PUBLIC_FACILITY,
} from '../constants/constants';

interface CategoryPage {
  key: string;
  label: string;
  icon: string;
  description: string;
}

/**
 * Expandable construction panel anchored to the right screen edge.
 * Folded: a slim golden-arrow tray. Expanded: category pages (golden paging
 * arrows), a 3-column building grid, and the selected building's stats with
 * the Purchase button. Purchase — not selection — arms the drag-to-place
 * ghost on the map; placing consumes the hold.
 *
 * The panel is also the future home of the event log feed: the scroll body
 * is a generic stack of <section>s, so a log section can slot in under the
 * picker later without restructuring.
 */
@Component({
  selector: 'app-build-menu',
  standalone: true,
  imports: [NgClass, CurrencyPipe, FormsModule, BuildingInfoComponent, ModalComponent],
  templateUrl: './build-menu.component.html',
  styleUrl: './build-menu.component.css',
})
export class BuildMenuComponent implements OnInit, OnDestroy {

  private subscription = new Subscription();

  readonly pages: CategoryPage[] = [
    {key: CATEGORY_ENERGY_PRODUCTION, label: 'Energy Production', icon: '☀', description: 'Renewable generation: solar fields and wind turbines on land or at sea.'},
    {key: CATEGORY_GRID_ASSET, label: 'Grid Assets', icon: '⚡', description: 'Substations and power lines that carry electricity across the city.'},
    {key: CATEGORY_HOUSING, label: 'Housing', icon: '⌂', description: 'Homes for your citizens, from detached houses to apartment blocks.'},
    {key: CATEGORY_COMMERCIAL, label: 'Commercial', icon: '◫', description: 'Offices, industry and services that earn gold and consume power.'},
    {key: CATEGORY_PUBLIC_FACILITY, label: 'Public Facilities', icon: '✦', description: 'Civic buildings that boost popularity, research and wellbeing.'},
    {key: CATEGORY_CITY_HIGHLIGHT, label: 'City Highlights', icon: '★', description: 'Landmark attractions that make your city famous.'},
    {key: CATEGORY_POWER_PLANT, label: 'Power Plants', icon: '▲', description: 'Large-scale generation on the industrial power-plant grounds.'},
  ];

  @HostBinding('class.expanded') expanded = true;
  pageIndex = 0;

  allBuildings: BuildingDTO[] = [];
  gameDTO?: GameDTO;
  selectedTile?: Tile;
  selectedInGame?: BuildingInGame;
  armedBuilding?: BuildingDTO;
  inspected?: BuildingDTO;

  solarPanelAmount: number = 0;
  validationError: string = '';

  constructor(private catalog: CatalogStore,
              private gameStore: GameStore,
              private tileService: TileService,
              private placementService: PlacementService,
              private purchaseService: PurchaseService,
              private colorService: ColorService,
              private roadBonusService: RoadBonusService) {
  }

  /** road-connection bonus of the selected placed building, if any */
  get selectedRoadBonus(): RoadBonus | undefined {
    return this.selectedTile ? this.roadBonusService.bonusForParcel(this.selectedTile.id) : undefined;
  }

  ngOnInit() {
    this.subscription.add(
      this.catalog.allBuildings$.subscribe(buildings => this.allBuildings = buildings));
    if (this.catalog.techs().length === 0) {
      this.subscription.add(this.catalog.loadTechs().subscribe());
    }
    this.subscription.add(
      this.gameStore.gameDTO$.subscribe(gameDTO => this.gameDTO = gameDTO ?? undefined));
    this.subscription.add(
      this.tileService.tile$.subscribe(tile => this.selectedTile = tile));
    this.subscription.add(
      this.tileService.selectedBuilding$.subscribe(building => {
        this.selectedInGame = building;
        this.solarPanelAmount = building?.solarPanelAmount ?? 0;
      }));
    this.subscription.add(
      this.placementService.armed$.subscribe(armed => this.armedBuilding = armed));
    this.subscription.add(
      this.placementService.error$.subscribe(message => this.validationError = message));
  }

  ngOnDestroy() {
    this.subscription.unsubscribe();
  }

  toggleExpanded() {
    this.expanded = !this.expanded;
  }

  get currentPage(): CategoryPage {
    return this.pages[this.pageIndex];
  }

  get visibleBuildings(): BuildingDTO[] {
    return this.allBuildings.filter(building => building.category === this.currentPage.key);
  }

  previousPage() {
    this.pageIndex = (this.pageIndex - 1 + this.pages.length) % this.pages.length;
    this.inspected = undefined;
  }

  nextPage() {
    this.pageIndex = (this.pageIndex + 1) % this.pages.length;
    this.inspected = undefined;
  }

  /**
   * Selection only highlights and shows stats — it never arms the cursor.
   * Picking a different building overrides any current selection or armed
   * hold outright (the hold is discarded, Purchase must be clicked again).
   */
  selectBuilding(building: BuildingDTO) {
    if (this.armedBuilding) {
      this.placementService.cancel();
    }
    this.inspected = this.inspected?.id === building.id ? undefined : building;
  }

  /** Reuses the ColorService selected-cue helper for the red-border class. */
  selectedCue(building: BuildingDTO): string {
    if (!this.inspected) {
      return '';
    }
    return this.colorService.toggleSelectedBuilding(building, this.inspected.id);
  }

  /** Purchase is the action that arms the drag-to-place ghost. */
  purchase() {
    if (this.inspected && this.canPurchase(this.inspected)) {
      this.placementService.arm(this.inspected);
    }
  }

  cancelArm() {
    this.placementService.cancel();
  }

  onDragStart(building: BuildingDTO, event: DragEvent) {
    this.inspected = building;
    this.placementService.arm(building);
    event.dataTransfer?.setData('text/plain', String(building.id));
  }

  canPurchase(building: BuildingDTO): boolean {
    return building.canBePurchased !== false && this.canAfford(building) && this.isTechUnlocked(building);
  }

  canAfford(building: BuildingDTO): boolean {
    return !this.gameDTO || this.gameDTO.funds >= building.price;
  }

  /** `requiresTech` gate (EVENTS_AND_BALANCE_REVIEW.md §b) — e.g. the Laboratory needs
   *  "engineering-basics" known before it can be purchased like any other building. */
  isTechUnlocked(building: BuildingDTO): boolean {
    if (!building.requiresTech) {
      return true;
    }
    const known = this.gameDTO?.raw.research?.known ?? [];
    return known.includes(building.requiresTech);
  }

  /** Tooltip text explaining why a building is greyed out — surfaced instead of a silent grey-out. */
  unavailableReason(building: BuildingDTO): string {
    if (building.canBePurchased === false) {
      return 'Not directly purchasable — this building only arrives as an investor offer.';
    }
    if (!this.isTechUnlocked(building)) {
      const tech = this.catalog.techById(building.requiresTech!);
      return `Requires: ${tech?.name ?? building.requiresTech}`;
    }
    if (!this.canAfford(building)) {
      return 'Not enough funds.';
    }
    return '';
  }

  thumbFor(building: BuildingDTO | BuildingInGame): string {
    return building.modelUrl && building.modelUrl.trim() !== ''
      ? building.modelUrl
      : building.imageUri;
  }

  // ------------------------------------------------- placed-building detail

  closeDetail() {
    this.tileService.setTile(undefined);
    this.tileService.setSelectedBuilding(undefined);
  }

  purchaseSolarPanels() {
    if (!this.selectedInGame || !this.gameDTO) {
      return;
    }
    this.purchaseService.purchaseSolarPanels(this.solarPanelAmount, this.selectedInGame, this.gameDTO)
      .subscribe({
        next: updatedDTO => this.applyDetailUpdate(updatedDTO),
        error: err => this.validationError = err?.error?.message ?? 'Purchase failed',
      });
  }

  purchasePowerLine() {
    if (!this.selectedTile || !this.gameDTO) {
      return;
    }
    this.purchaseService.purchasePowerline(this.selectedTile, this.gameDTO)
      .subscribe({
        next: updatedDTO => this.applyDetailUpdate(updatedDTO),
        error: err => this.validationError = err?.error?.message ?? 'Purchase failed',
      });
  }

  private applyDetailUpdate(updatedDTO: GameDTO) {
    // updatedDTO was already applied to GameStore by the purchase call itself.
    if (this.selectedTile) {
      const updatedTile = updatedDTO.tiles.find(tile => tile.id === this.selectedTile!.id);
      if (updatedTile) {
        this.tileService.setTile(updatedTile);
        this.tileService.setSelectedBuilding(updatedTile.building);
      }
    }
  }

  resetValidationError() {
    this.validationError = '';
  }
}
