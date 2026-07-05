import {Component, OnInit} from '@angular/core';
import {IsoMapComponent} from '../iso/iso-map.component';
import {BuildMenuComponent} from '../build-menu/build-menu.component';

@Component({
  selector: 'app-building-dashboard',
  templateUrl: './building-dashboard.component.html',
  styleUrls: ['./building-dashboard.component.css'],
  standalone: true,
  imports: [IsoMapComponent, BuildMenuComponent]
})
export class BuildingDashboardComponent implements OnInit {

  ngOnInit() {
    window.scroll(0, 0);
  }
}
