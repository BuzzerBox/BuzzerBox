import {ComponentFixture, TestBed} from '@angular/core/testing';
import {BehaviorSubject, of} from 'rxjs';

import {ConnectComponent} from './connect.component';
import {GameService} from '../../services/game.service';
import {NO_ERRORS_SCHEMA, provideZoneChangeDetection} from '@angular/core';
import {IPreviewTeam} from '../../../../../shared/shared';

describe('ConnectComponent', () => {
  let component: ConnectComponent;
  let fixture: ComponentFixture<ConnectComponent>;
  let teams: BehaviorSubject<IPreviewTeam[]>;

  beforeEach(async () => {
    teams = new BehaviorSubject<IPreviewTeam[]>([]);
    const game = {
      useAsScreen: () => undefined,
      observeDisplayTheme: () => of({themeId: 'studio'}),
      observeIsWebsocketConnected: () => of(true),
      observePreviewTeams: () => teams.asObservable()
    };
    await TestBed.configureTestingModule({
      declarations: [ ConnectComponent ],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [provideZoneChangeDetection(), {provide: GameService, useValue: game}]
    })
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(ConnectComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('[CU0171] should create', () => {
    expect(component).toBeTruthy();
  });

  it('[CU0172] shows the teams the master is entering', () => {
    const names = () => [...fixture.nativeElement.querySelectorAll('.team')].map((li: HTMLElement) => li.textContent.trim());
    expect(names()).toEqual([]);
    teams.next([{name: 'Blau', color: '#1e88e5'}, {name: 'Quizzers'}]);
    fixture.detectChanges();
    expect(names()).toEqual(['Blau', 'Quizzers']);
    teams.next([]);
    fixture.detectChanges();
    expect(names()).toEqual([]);
  });

  it('[CU0173] highlights the team that is being edited', () => {
    const editing = () => [...fixture.nativeElement.querySelectorAll('.team.editing')].map((li: HTMLElement) => li.textContent.trim());
    teams.next([{name: 'Blau', color: '#1e88e5'}, {name: 'Quizzers', editing: true}]);
    fixture.detectChanges();
    expect(editing()).toEqual(['Quizzers']);
    teams.next([{name: 'Blau', color: '#1e88e5'}, {name: 'Quizzers'}]);
    fixture.detectChanges();
    expect(editing()).toEqual([]);
  });
});
