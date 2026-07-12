import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting} from '@angular/common/http/testing';

import {TechTreeComponent} from './tech-tree.component';

describe('TechTreeComponent', () => {
  let component: TechTreeComponent;
  let fixture: ComponentFixture<TechTreeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TechTreeComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(TechTreeComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
