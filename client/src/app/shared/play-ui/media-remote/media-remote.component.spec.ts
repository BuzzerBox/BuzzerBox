import {MatIconModule} from '@angular/material/icon';
import {NEVER} from 'rxjs';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MediaRemoteComponent } from './media-remote.component';
import {GameService} from '../../../services/game.service';
import {IMediaVolume, IQuestion, PacketHelper} from '../../../../../../shared/shared';

describe('MediaRemoteComponent', () => {
  let component: MediaRemoteComponent;
  let fixture: ComponentFixture<MediaRemoteComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MatIconModule],
      providers: [{
        provide: GameService,
        useValue: {
          getCurrentMediaVolume: () => PacketHelper.getDefaultMediaVolume(),
          observeMediaStateUpdates: () => NEVER,
          observeMediaVolume: () => NEVER
        } satisfies Partial<GameService>
      }],
      declarations: [ MediaRemoteComponent ]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(MediaRemoteComponent);
    component = fixture.componentInstance;
    const question: IQuestion = {
      text: 'Which city is this?',
      answers: [],
      show: true,
      mediaDetails: {fileSrc: 'city.jpg'}
    };
    fixture.componentRef.setInput('question', question);
    fixture.detectChanges();
  });

  it('[CU0241] should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('MediaRemoteComponent volume', () => {
  let component: MediaRemoteComponent;
  let setMediaVolume: jasmine.Spy;

  beforeEach(() => {
    setMediaVolume = jasmine.createSpy('setMediaVolume');
    component = new MediaRemoteComponent({setMediaVolume} as unknown as GameService);
  });

  const lastVolume = (): IMediaVolume => setMediaVolume.calls.mostRecent().args[0];

  it('[CU0242] shows a muted volume as 0', () => {
    component.mediaVolume = {volume: 0.6, muted: true};
    expect(component.getVolumePercent()).toBe(0);
    component.mediaVolume = {volume: 0.6, muted: false};
    expect(component.getVolumePercent()).toBe(60);
  });

  it('[CU0243] keeps the volume when muting, and brings it back when turning the sound on', () => {
    component.mediaVolume = {volume: 0.6, muted: false};
    component.toggleMute();
    expect(lastVolume()).toEqual({volume: 0.6, muted: true});
    component.mediaVolume = lastVolume();
    component.toggleMute();
    expect(lastVolume()).toEqual({volume: 0.6, muted: false});
  });

  it('[CU0244] mutes when the slider goes to 0, keeping the volume', () => {
    component.mediaVolume = {volume: 0.6, muted: false};
    component.setVolume(0);
    expect(lastVolume()).toEqual({volume: 0.6, muted: true});
  });

  it('[CU0245] keeps the volume from before dragging the slider down to 0', () => {
    component.mediaVolume = {volume: 0.6, muted: false};
    component.onVolumeDragStart();
    // the slider sets the steps on the way down
    for (const percent of [40, 20, 5]) {
      component.setVolume(percent);
      component.mediaVolume = lastVolume();
    }
    component.setVolume(0);
    component.mediaVolume = lastVolume();
    component.onVolumeDragEnd();
    expect(lastVolume()).toEqual({volume: 0.6, muted: true});
    // the slider's change event after the drag
    component.setVolume(0);
    expect(lastVolume()).toEqual({volume: 0.6, muted: true});
  });

  it('[CU0246] turns the sound on when the slider leaves 0', () => {
    component.mediaVolume = {volume: 0.6, muted: true};
    component.setVolume(30);
    expect(lastVolume()).toEqual({volume: 0.3, muted: false});
  });

  it('[CU0247] turns the sound on at the default volume when there is none to bring back', () => {
    component.mediaVolume = {volume: 0, muted: true};
    component.toggleMute();
    expect(lastVolume()).toEqual({volume: 1, muted: false});
  });
});
