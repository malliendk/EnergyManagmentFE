import {Component} from '@angular/core';
import {RouterOutlet} from '@angular/router';

/**
 * The whole app used to live here (~40 state fields, `@if`-toggled
 * dashboards — see FRONTEND_INVENTORY.md §2/§7). It now shrinks to a router
 * shell (FRONTEND_ARCHITECTURE.md §3); every screen is a routed feature
 * under `features/`.
 */
@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
  standalone: true,
  imports: [RouterOutlet],
})
export class AppComponent {
}
