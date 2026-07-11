import {Component, OnInit, inject} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {Router} from '@angular/router';
import {MapsApi} from '../../core/api/maps.api';
import {CatalogStore} from '../../core/state/catalog.store';
import {GameStore} from '../../core/state/game.store';
import {SessionStore} from '../../core/state/session.store';
import {RawMapSummaryDTO} from '../../core/api/api-types';
import {Supervisor} from '../../dtos/supervisor';
import {SupervisorComponent} from '../../game-dto/supervisor/supervisor.component';

/**
 * `/` — the start flow: mode → map → supervisor → `POST /api/games` → `/game/:id`.
 * F1 scope: functional, no map cards/thumbnails yet (that polish is Phase F3
 * per FRONTEND_ARCHITECTURE.md §7/§13 — "start flow with map cards +
 * thumbnails").
 */
@Component({
  selector: 'app-start',
  standalone: true,
  imports: [CommonModule, FormsModule, SupervisorComponent],
  templateUrl: './start.component.html',
  styleUrl: './start.component.css',
})
export class StartComponent implements OnInit {

  private readonly mapsApi = inject(MapsApi);
  private readonly catalog = inject(CatalogStore);
  private readonly gameStore = inject(GameStore);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);

  readonly modes: Array<'SCENARIO' | 'SANDBOX' | 'EXPLORE'> = ['SCENARIO', 'SANDBOX', 'EXPLORE'];
  mode: 'SCENARIO' | 'SANDBOX' | 'EXPLORE' = 'SCENARIO';
  maps: RawMapSummaryDTO[] = [];
  selectedMapId?: string;
  supervisor?: Supervisor;
  isLoading = false;
  errorMessage = '';

  ngOnInit() {
    this.catalog.loadBuildings().subscribe();
    this.loadMaps();
  }

  loadMaps() {
    this.mapsApi.list().subscribe(maps => {
      this.maps = maps.filter(m => (m.modes ?? []).includes(this.mode));
      this.selectedMapId = this.maps[0]?.id;
    });
  }

  setMode(mode: 'SCENARIO' | 'SANDBOX' | 'EXPLORE') {
    this.mode = mode;
    this.loadMaps();
  }

  getSupervisor(supervisor: Supervisor) {
    this.supervisor = supervisor;
  }

  startGame() {
    if (!this.selectedMapId || !this.supervisor) {
      this.errorMessage = 'Choose a map and a supervisor first.';
      return;
    }
    this.isLoading = true;
    this.errorMessage = '';
    this.gameStore.create({
      mapId: this.selectedMapId,
      mode: this.mode,
      supervisorId: this.supervisor.id,
    }).subscribe({
      next: gameDTO => {
        this.session.chooseSupervisor(this.supervisor!);
        this.router.navigate(['/game', gameDTO.gameId]);
      },
      error: err => {
        this.isLoading = false;
        this.errorMessage = err?.error?.message ?? 'Could not start the game.';
      },
    });
  }
}
