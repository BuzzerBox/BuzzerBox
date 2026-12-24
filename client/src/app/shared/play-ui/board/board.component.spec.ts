import {ComponentFixture, TestBed} from '@angular/core/testing';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {TranslocoModule} from '@jsverse/transloco';
import {GameService} from '../../../services/game.service';
import {boardProgress, EPacketTypes, IGameState, IJeopardyRound, Rounds} from '../../../../../../shared/shared';
import {BoardComponent} from './board.component';

describe('BoardComponent', () => {
  let fixture: ComponentFixture<BoardComponent>;
  let command: jasmine.Spy;
  let round: IJeopardyRound;
  let state: IGameState;
  const root = (): HTMLElement => fixture.nativeElement;
  const button = (selector: string) => root().querySelector<HTMLButtonElement>(selector);

  beforeEach(() => {
    command = jasmine.createSpy('boardCommand');
    const teams = [{teamId: 'red', name: 'Red'}];
    TestBed.configureTestingModule({
      imports: [MatButtonModule, MatIconModule, TranslocoModule],
      declarations: [BoardComponent],
      providers: [{provide: GameService, useValue: {
        findTeam: (id: string) => teams.find(t => t.teamId === id), getTeams: () => teams, boardCommand: command
      }}]
    });
    fixture = TestBed.createComponent(BoardComponent);
    const categories = Array.from({length: 7}, (_, i) => ({id: 'c' + i, name: 'Topic ' + i}));
    round = {
      id: 'grid', name: 'Board', mode: 'jeopardy', unassignedQuestions: [], categories,
      levels: [{id: 'level', value: 300}],
      tiles: categories.map(c => ({id: 'tile-' + c.id, categoryId: c.id, levelId: 'level', questions: []}))
    };
    state = {} as IGameState;
    Rounds.init(state, [round], 'question');
    const p = boardProgress(state);
    p.pickingTeamId = 'red';
    fixture.componentRef.setInput('round', round);
    fixture.componentRef.setInput('progress', p);
    fixture.componentRef.setInput('isMaster', true);
    fixture.detectChanges();
  });

  it('[CU0324] confirms the last local selection using only the tile ID', () => {
    button('[aria-label="Topic 0 300"]').click();
    button('[aria-label="Topic 1 300"]').click();
    fixture.detectChanges();
    expect(command).not.toHaveBeenCalled();
    expect(button('[aria-pressed=true]').getAttribute('aria-label')).toBe('Topic 1 300');
    button('footer > button').click();
    expect(command).toHaveBeenCalledOnceWith({packetType: EPacketTypes.SELECT_QUESTION, tileId: 'tile-c1'});
  });

  it('[CU0325] follows the shared page and clears a pending choice when the page changes', () => {
    button('.tile').click();
    fixture.componentRef.setInput('progress', {...boardProgress(state), boardPage: 1});
    fixture.detectChanges();
    expect(root().querySelectorAll('.tile').length).toBe(1);
    expect(button('.tile').getAttribute('aria-label')).toBe('Topic 6 300');
    expect(button('footer > button').disabled).toBeTrue();
  });

  it('[CU0326] shows blank spent cells and no controls on the audience screen', () => {
    fixture.componentRef.setInput('isMaster', false);
    fixture.componentRef.setInput('progress', {...boardProgress(state), usedTileIds: ['tile-c1']});
    fixture.detectChanges();
    expect(root().querySelectorAll('.tile').length).toBe(5);
    expect(root().querySelector('.spent').textContent).toBe('');
    expect(root().querySelector('button,select')).toBeNull();
    expect(root().querySelector('header').textContent).toContain('Red');
  });
});
