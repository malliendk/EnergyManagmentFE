import {Injectable, signal} from '@angular/core';

export type ViewMode = 'iso' | 'first-person';

/**
 * Which renderer shows the city: the isometric SVG map or the first-person
 * Three.js walk view. The walk view snapshots the game state when entered;
 * switching back fully disposes the 3D scene.
 */
@Injectable({
  providedIn: 'root'
})
export class ViewModeService {

  readonly mode = signal<ViewMode>('iso');

  toggle() {
    this.mode.update(mode => mode === 'iso' ? 'first-person' : 'iso');
  }

  set(mode: ViewMode) {
    this.mode.set(mode);
  }
}
