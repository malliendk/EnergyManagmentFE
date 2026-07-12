import {Routes} from '@angular/router';
import {gameGuard} from './core/guards/game.guard';

/**
 * Real router (FRONTEND_ARCHITECTURE.md §3), replacing the `@if`-toggled
 * `AppComponent`. `/game/:gameId` and its children go through `gameGuard`,
 * which resolves the game (or redirects to `/`) and opens its SSE stream.
 */
export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/start/start.component').then(m => m.StartComponent),
  },
  {
    path: 'menu',
    loadComponent: () => import('./game-dto/main-menu/main-menu.component').then(m => m.MainMenuComponent),
  },
  {
    path: 'game/:gameId',
    canActivate: [gameGuard],
    children: [
      {
        path: '',
        loadComponent: () => import('./features/city/city.component').then(m => m.CityComponent),
      },
      {
        path: 'townhall',
        loadComponent: () => import('./features/townhall/townhall-page.component').then(m => m.TownhallPageComponent),
      },
      {
        path: 'supervisor',
        loadComponent: () => import('./features/supervisor/supervisor-page.component').then(m => m.SupervisorPageComponent),
      },
      {
        path: 'plants',
        loadComponent: () => import('./features/plants/plants-page.component').then(m => m.PlantsPageComponent),
      },
      {
        path: 'research',
        loadComponent: () => import('./features/research/research-page.component').then(m => m.ResearchPageComponent),
      },
      {
        path: 'achievements',
        loadComponent: () => import('./features/achievements/achievements-page.component').then(m => m.AchievementsPageComponent),
      },
    ],
  },
  {path: '**', redirectTo: ''},
];
