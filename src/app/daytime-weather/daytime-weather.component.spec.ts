import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting} from '@angular/common/http/testing';

import {DaytimeWeatherComponent} from './daytime-weather.component';

describe('DaytimeWeatherComponent', () => {
  let component: DaytimeWeatherComponent;
  let fixture: ComponentFixture<DaytimeWeatherComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DaytimeWeatherComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(DaytimeWeatherComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
