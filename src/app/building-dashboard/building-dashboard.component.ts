import {Component, OnInit} from '@angular/core';
import {IsoMapComponent} from '../iso/iso-map.component';
import {BuildMenuComponent} from '../build-menu/build-menu.component';
import {WalkViewComponent} from '../walk/walk-view.component';
import {ViewModeService} from '../services/view-mode.service';

@Component({
  selector: 'app-building-dashboard',
  templateUrl: './building-dashboard.component.html',
  styleUrls: ['./building-dashboard.component.css'],
  standalone: true,
  imports: [IsoMapComponent, BuildMenuComponent, WalkViewComponent]
})
export class BuildingDashboardComponent implements OnInit {

  constructor(public viewMode: ViewModeService) {
  }

  ngOnInit() {
    window.scroll(0, 0);
  }
}
