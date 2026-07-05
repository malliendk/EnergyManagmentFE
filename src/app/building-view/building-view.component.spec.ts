import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting} from '@angular/common/http/testing';

import {BuildingViewComponent} from './building-view.component';

describe('BuildingViewComponent', () => {
  let component: BuildingViewComponent;
  let fixture: ComponentFixture<BuildingViewComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BuildingViewComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(BuildingViewComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
