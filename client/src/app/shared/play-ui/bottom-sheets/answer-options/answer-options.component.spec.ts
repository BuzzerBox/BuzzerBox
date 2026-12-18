import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MAT_BOTTOM_SHEET_DATA, MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MatListModule } from '@angular/material/list';
import { AnswerOptionsComponent, IBottomSheetsAnswerOptionsData } from './answer-options.component';

describe('AnswerOptionsComponent', () => {
  let component: AnswerOptionsComponent;
  let fixture: ComponentFixture<AnswerOptionsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MatListModule],
      declarations: [AnswerOptionsComponent],
      providers: [
        {provide: MatBottomSheetRef, useValue: jasmine.createSpyObj('MatBottomSheetRef', ['dismiss'])},
        {provide: MAT_BOTTOM_SHEET_DATA, useValue: {isAnswerLoggedIn: false} satisfies IBottomSheetsAnswerOptionsData}
      ]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(AnswerOptionsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('[CU0209] should create', () => {
    expect(component).toBeTruthy();
  });
});
