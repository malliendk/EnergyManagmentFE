import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting} from '@angular/common/http/testing';

import {TownHallDashboardComponent} from './town-hall-dashboard.component';

describe('TownHallDashboardComponent', () => {
  let component: TownHallDashboardComponent;
  let fixture: ComponentFixture<TownHallDashboardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TownHallDashboardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(TownHallDashboardComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
