import {NEVER} from 'rxjs';
import {provideTestGame} from '../../../../testing/game';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { QuestionPaneComponent } from './question-pane.component';

describe('QuestionPaneComponent', () => {
  let component: QuestionPaneComponent;
  let fixture: ComponentFixture<QuestionPaneComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      teardown: {destroyAfterEach: true},
      providers: [provideTestGame({
        observeAnswerSetStatePacket: () => NEVER,
        observeGradeAnswerPackets: () => NEVER,
        observeMediaStateUpdates: () => NEVER
      })],
      declarations: [ QuestionPaneComponent ]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(QuestionPaneComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('[CU0275] should create', () => {
    expect(component).toBeTruthy();
  });
});
