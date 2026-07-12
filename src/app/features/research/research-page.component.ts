import {Component} from '@angular/core';
import {NavbarComponent} from '../../game-dto/navbar/navbar.component';
import {TechTreeComponent} from '../../tech-tree/tech-tree.component';

/** `/game/:gameId/research` — the F8 tech-tree view (FRONTEND_ARCHITECTURE.md §11). */
@Component({
  selector: 'app-research-page',
  standalone: true,
  imports: [NavbarComponent, TechTreeComponent],
  template: `
    <app-navbar></app-navbar>
    <app-tech-tree></app-tech-tree>
  `,
})
export class ResearchPageComponent {
}
