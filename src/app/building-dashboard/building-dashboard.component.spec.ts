import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting} from '@angular/common/http/testing';

import {BuildingDashboardComponent} from './building-dashboard.component';

describe('BuildingDashboardComponent', () => {
  let component: BuildingDashboardComponent;
  let fixture: ComponentFixture<BuildingDashboardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BuildingDashboardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(BuildingDashboardComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders the isometric map and the build menu', () => {
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('app-iso-map')).toBeTruthy();
    expect(el.querySelector('app-build-menu')).toBeTruthy();
  });
});
