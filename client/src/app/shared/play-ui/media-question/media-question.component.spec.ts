import {MatIconModule} from '@angular/material/icon';
import {NEVER} from 'rxjs';
import {GameService} from '../../../services/game.service';
import {IMediaDetails} from '../../../../../../shared/shared';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MediaQuestionComponent } from './media-question.component';

describe('MediaQuestionComponent', () => {
  let component: MediaQuestionComponent;
  let fixture: ComponentFixture<MediaQuestionComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MatIconModule],
      providers: [{
        provide: GameService,
        useValue: {
          observeMediaStateUpdates: () => NEVER,
          observeMediaVolume: () => NEVER
        } satisfies Partial<GameService>
      }],
      declarations: [ MediaQuestionComponent ]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(MediaQuestionComponent);
    component = fixture.componentInstance;
    const media: IMediaDetails = {fileSrc: 'city.jpg'};
    fixture.componentRef.setInput('media', media);
    fixture.detectChanges();
  });

  it('[CU0240] should create', () => {
    expect(component).toBeTruthy();
  });
});
