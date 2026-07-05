import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting} from '@angular/common/http/testing';

import {PowerlinePurchaseComponent} from './powerline-purchase.component';

describe('PowerlinePurchaseComponent', () => {
  let component: PowerlinePurchaseComponent;
  let fixture: ComponentFixture<PowerlinePurchaseComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PowerlinePurchaseComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(PowerlinePurchaseComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
