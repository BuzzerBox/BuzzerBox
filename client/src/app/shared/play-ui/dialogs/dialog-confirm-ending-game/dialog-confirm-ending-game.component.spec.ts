import {MatDialogModule, MatDialogRef} from '@angular/material/dialog';
import {MatButtonModule} from '@angular/material/button';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DialogConfirmEndingGameComponent } from './dialog-confirm-ending-game.component';

describe('DialogConfirmEndingGameComponent', () => {
  let component: DialogConfirmEndingGameComponent;
  let fixture: ComponentFixture<DialogConfirmEndingGameComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MatDialogModule, MatButtonModule],
      providers: [{provide: MatDialogRef, useValue: jasmine.createSpyObj('MatDialogRef', ['close'])}],
      declarations: [ DialogConfirmEndingGameComponent ]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(DialogConfirmEndingGameComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('[CU0219] should create', () => {
    expect(component).toBeTruthy();
  });
});
