import {MatProgressSpinnerModule} from '@angular/material/progress-spinner';
import {LoadingSpinnerComponent} from '../../shared/loading-spinner/loading-spinner.component';
import {provideTestGame} from '../../../testing/game';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { StartComponent } from './start.component';

describe('StartComponent', () => {
  let component: StartComponent;
  let fixture: ComponentFixture<StartComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MatProgressSpinnerModule],
      providers: [provideTestGame()],
      declarations: [StartComponent, LoadingSpinnerComponent]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(StartComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('[CU0146] should create', () => {
    expect(component).toBeTruthy();
  });
});
