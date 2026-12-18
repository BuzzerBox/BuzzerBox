import {MatIconModule} from '@angular/material/icon';
import {MatTreeModule} from '@angular/material/tree';
import {MatButtonModule} from '@angular/material/button';
import {NEVER} from 'rxjs';
import {StorageService} from '../../services/storage.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SelectMediaComponent } from './select-media.component';

describe('SelectMediaComponent', () => {
  let component: SelectMediaComponent;
  let fixture: ComponentFixture<SelectMediaComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      teardown: {destroyAfterEach: true},
      imports: [MatIconModule, MatTreeModule, MatButtonModule],
      providers: [{
        provide: StorageService,
        useValue: {observeGameMediaChanges: () => NEVER} satisfies Partial<StorageService>
      }],
      declarations: [ SelectMediaComponent ]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(SelectMediaComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('[CU0135] should create', () => {
    expect(component).toBeTruthy();
  });
});
