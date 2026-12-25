import {fakeAsync, tick} from '@angular/core/testing';
import {Subject} from 'rxjs';
import {IBuzzer, IGameInstanceState, IGameState, IPreviewTeam, ITeam} from '../../../../../shared/shared';
import {PrepareGameComponent} from './prepare-game.component';

describe('PrepareGameComponent', () => {
  const box = (id: string): IBuzzer => ({id, name: id, keyBind: '', byteBind: '', type: 'serial'});
  const udp = (mac: string): IBuzzer => ({id: 'udp:' + mac, name: mac, keyBind: '', byteBind: '', type: 'udp', online: true});

  let buzzers: IBuzzer[];
  let buzzersSubject: Subject<IBuzzer[]>;
  let component: PrepareGameComponent;
  let presses: Subject<{buzzerType: string; buzzerIds: string[]}>;
  let registration: jasmine.Spy;
  // ANALOG_BUZZERS of the box
  let analogBuzzers: boolean;
  // what the screens were sent last, see GameService.previewTeams
  let previewed: IPreviewTeam[][];

  beforeEach(() => {
    analogBuzzers = true;
    previewed = [];
  });

  const create = (state: IGameInstanceState = null) => {
    buzzersSubject = new Subject<IBuzzer[]>();
    presses = new Subject();
    registration = jasmine.createSpy('setTeamRegistration');
    const game = {
      setTeamRegistration: registration,
      teamPresses: presses,
      setupFailed: new Subject(),
      useAsMaster: () => undefined,
      previewTeams: (teams: IPreviewTeam[]) => previewed.push(teams),
      hasAnalogBuzzers: () => analogBuzzers,
      getAvailableBuzzers: () => buzzers,
      observeAvailableBuzzers: () => buzzersSubject.asObservable(),
      // the teams' buzzers are found by ID here, which is enough for these tests
      mapTeamsToBuzzers: (teams: ITeam[], gameState?: IGameState) => ({
        teams: teams
          .map(team => ({...team, buzzerIndex: buzzers.findIndex(b => b.id === team.buzzerId)}))
          .filter(team => team.buzzerIndex >= 0),
        gameState
      })
    };
    component = new PrepareGameComponent(game as never, null, null, null);
    component.state = state;
    (component as unknown as {initTeams: () => void}).initTeams();
  };
  const changeBuzzers = (newBuzzers: IBuzzer[]) => {
    buzzers = newBuzzers;
    buzzersSubject.next(newBuzzers);
  };
  const rowIds = () => component.rows.map(row => row.buzzer.id);

  afterEach(() => component.ngOnDestroy());

  it('[CU0112] shows the active teams on the screens as they are entered, and takes them off when the page is left', fakeAsync(() => {
    buzzers = [box('b0'), box('b1'), box('b2')];
    create();
    component.setActive(component.rows[0], true);
    component.setActive(component.rows[1], true);
    tick(1000);
    expect(previewed.at(-1).map(team => team.name)).toEqual(['Team 1', 'Team 2']);
    expect(previewed.at(-1)[0].color).toBe(component.getColor(component.rows[0]));
    const count = previewed.length;
    // typing sends once things calm down
    const control = component.teamsFormGroup.get(component.rows[1].controlName);
    control.setValue('Q');
    control.setValue('Quizzers ');
    tick(100);
    expect(previewed.length).toBe(count);
    tick(1000);
    expect(previewed.length).toBe(count + 1);
    expect(previewed.at(-1).map(team => team.name)).toEqual(['Team 1', 'Quizzers']);
    // a team that is switched on, and one without a name, which isn't shown
    component.setActive(component.rows[2], true);
    component.teamsFormGroup.get(component.rows[0].controlName).setValue('  ');
    tick(1000);
    expect(previewed.at(-1).map(team => team.name)).toEqual(['Quizzers', 'Team 3']);
    component.ngOnDestroy();
    expect(previewed.at(-1)).toEqual([]);
  }));

  it('[CU0113] marks the team whose name is being edited', fakeAsync(() => {
    buzzers = [box('b0'), box('b1')];
    create();
    component.setActive(component.rows[0], true);
    component.setActive(component.rows[1], true);
    tick(1000);
    expect(previewed.at(-1).some(team => team.editing)).toBeFalse();
    component.setEditingRow(component.rows[1]);
    tick(1000);
    expect(previewed.at(-1).map(team => !!team.editing)).toEqual([false, true]);
    // moving from one field to the next sends once
    const count = previewed.length;
    component.setEditingRow(null);
    component.setEditingRow(component.rows[0]);
    tick(1000);
    expect(previewed.length).toBe(count + 1);
    expect(previewed.at(-1).map(team => !!team.editing)).toEqual([true, false]);
    component.setEditingRow(null);
    tick(1000);
    expect(previewed.at(-1).some(team => team.editing)).toBeFalse();
  }));

  it('[CU0114] offers no choice without wireless buzzers and shows those of the box', () => {
    buzzers = [box('b0'), box('b1'), box('b2')];
    create();
    expect(component.canChooseBuzzerType()).toBeFalse();
    expect(rowIds()).toEqual(['b0', 'b1', 'b2']);
    expect(component.getActiveCount()).toBe(0);
  });

  it('[CU0115] shows the buzzers of one kind only and switches between them', () => {
    buzzers = [box('b0'), box('b1'), udp('01'), udp('02'), udp('03')];
    create();
    expect(component.canChooseBuzzerType()).toBeTrue();
    // the wireless buzzers are online, so they are the default
    expect(component.buzzerType).toBe('udp');
    expect(rowIds()).toEqual(['udp:01', 'udp:02', 'udp:03']);
    // none of them play yet, named in order, with their index among all buzzers
    expect(component.getActiveCount()).toBe(0);
    expect(component.rows.map(row => row.buzzerIndex)).toEqual([2, 3, 4]);
    expect(component.teamsFormGroup.get(component.rows[0].controlName).value).toBe('Team 1');
    component.chooseBuzzerType('serial');
    expect(rowIds()).toEqual(['b0', 'b1']);
  });

  it('[CU0116] keeps the buzzers of the box when the wireless ones are offline', () => {
    buzzers = [box('b0'), box('b1'), {...udp('01'), online: false}];
    create();
    expect(component.buzzerType).toBe('serial');
    expect(rowIds()).toEqual(['b0', 'b1']);
  });

  it('[CU0117] switches a new game to a wireless buzzer that comes online, until the master chose or changed the teams', () => {
    buzzers = [box('b0'), box('b1'), {...udp('01'), online: false}];
    create();
    changeBuzzers([box('b0'), box('b1'), udp('01')]);
    expect(component.buzzerType).toBe('udp');
    expect(rowIds()).toEqual(['udp:01']);

    buzzers = [box('b0'), box('b1')];
    create();
    component.teamsFormGroup.get(component.rows[0].controlName).markAsDirty();
    changeBuzzers([box('b0'), box('b1'), udp('01')]);
    expect(component.buzzerType).toBe('serial');

    buzzers = [box('b0'), box('b1')];
    create();
    component.chooseBuzzerType('serial');
    changeBuzzers([box('b0'), box('b1'), udp('01')]);
    expect(component.buzzerType).toBe('serial');
  });

  it('[CU0118] continues a game of the box with its buzzers although wireless ones are online', () => {
    buzzers = [box('b0'), box('b1'), udp('01')];
    create({teams: [{name: 'A', buzzerId: 'b0', teamId: 'b0', buzzerIndex: 0, points: 3}]} as IGameInstanceState);
    expect(component.buzzerType).toBe('serial');
    expect(component.dropsSavedTeams()).toBeFalse();
  });

  it('[CU0119] adds a wireless buzzer that turns up, keeping what was entered', () => {
    buzzers = [box('b0'), box('b1'), udp('01')];
    create();
    component.chooseBuzzerType('udp');
    component.teamsFormGroup.get(component.rows[0].controlName).setValue('Funk');
    changeBuzzers([...buzzers, udp('02')]);
    expect(rowIds()).toEqual(['udp:01', 'udp:02']);
    expect(component.teamsFormGroup.get(component.rows[0].controlName).value).toBe('Funk');
  });

  it('[CU0120] keeps wireless names when buzzers return in another order', () => {
    buzzers = [box('b0'), box('b1'), udp('01'), udp('02')];
    create();
    component.chooseBuzzerType('udp');
    component.teamsFormGroup.get(component.rows[0].controlName).setValue('Funk 01');
    // a restarted server found them the other way round
    changeBuzzers([box('n0'), box('n1'), udp('02'), udp('01')]);
    expect(rowIds()).toEqual(['udp:02', 'udp:01']);
    expect(component.teamsFormGroup.get(component.rows[1].controlName).value).toBe('Funk 01');
  });

  it('[CU0121] continues a wireless game with the wireless buzzers, and warns when switching away', () => {
    buzzers = [box('b0'), box('b1'), udp('01'), udp('02')];
    const teams: ITeam[] = [
      {name: 'A', buzzerId: 'udp:01', teamId: 'udp:01', buzzerIndex: 2, points: 3},
      {name: 'B', buzzerId: 'udp:02', teamId: 'udp:02', buzzerIndex: 3, points: 1}
    ];
    create({teams} as IGameInstanceState);
    expect(component.buzzerType).toBe('udp');
    expect(component.getActiveCount()).toBe(2);
    expect(component.dropsSavedTeams()).toBeFalse();
    component.chooseBuzzerType('serial');
    expect(component.dropsSavedTeams()).toBeTrue();
    expect(component.getActiveCount()).toBe(0);
  });

  it('[CU0122] shows the colors of the cases and tells which teams share one', () => {
    buzzers = [box('b0'), box('b1'), {...udp('01'), color: '#1e88e5'}, {...udp('02'), color: '#1e88e5'}, udp('03')];
    create();
    component.chooseBuzzerType('udp');
    expect(component.getColor(component.rows[0])).toBe('#1e88e5');
    expect(component.hasCaseColor(component.rows[0])).toBeTrue();
    expect(component.hasCaseColor(component.rows[2])).toBeFalse();
    component.setActive(component.rows[0], true);
    component.setActive(component.rows[1], true);
    expect(component.getTeamsWithSameColor()).toEqual(['Blau', 'Blau 2']);
    component.setActive(component.rows[1], false);
    component.setActive(component.rows[2], true);
    expect(component.getTeamsWithSameColor()).toEqual([]);
  });

  it('[CU0123] names new teams after the color of their buzzer, until the name is changed by hand', () => {
    buzzers = [box('b0'), {...udp('01'), color: '#fb8c00'}, udp('02'), udp('03')];
    create();
    component.chooseBuzzerType('udp');
    const names = () => component.rows.map(row => component.teamsFormGroup.get(row.controlName).value);
    expect(names()).toEqual(['Orange', 'Team 2', 'Team 3']);
    // a color that turns up later
    component.teamsFormGroup.get(component.rows[2].controlName).setValue('Die Füchse');
    changeBuzzers([box('b0'), {...udp('01'), color: '#fb8c00'}, {...udp('02'), color: '#fdd835'}, {...udp('03'), color: '#fdd835'}]);
    expect(names()).toEqual(['Orange', 'Gelb', 'Die Füchse']);
  });

  it('[CU0124] offers only the wireless buzzers on a box without analog ones, also before one is online', () => {
    analogBuzzers = false;
    buzzers = [];
    create();
    expect(component.canChooseBuzzerType()).toBeFalse();
    expect(component.buzzerType).toBe('udp');
    expect(rowIds()).toEqual([]);
    changeBuzzers([udp('01'), udp('02')]);
    expect(component.canChooseBuzzerType()).toBeFalse();
    expect(rowIds()).toEqual(['udp:01', 'udp:02']);
  });

  it('[CU0125] drops the teams of a game played with analog buzzers on a box without them', () => {
    analogBuzzers = false;
    buzzers = [udp('01')];
    create({teams: [{name: 'A', buzzerId: 'b0', teamId: 'b0', buzzerIndex: 0, points: 3}]} as IGameInstanceState);
    expect(component.buzzerType).toBe('udp');
    expect(component.dropsSavedTeams()).toBeTrue();
  });

  it('[CU0126] keeps the names of a continued game', () => {
    buzzers = [box('b0'), {...udp('01'), color: '#fb8c00'}, {...udp('02'), color: '#1e88e5'}];
    create({teams: [{name: 'A', buzzerId: 'udp:01', teamId: 'udp:01', buzzerIndex: 1, points: 3}]} as IGameInstanceState);
    expect(component.rows.map(row => component.teamsFormGroup.get(row.controlName).value)).toEqual(['A', 'Blau']);
  });

  it('[CU0305] joins a batch once and restores manual exclusions across type changes', fakeAsync(() => {
    buzzers = [box('a'), box('b'), udp('01')];
    create();
    component.chooseBuzzerType('serial');
    const press = () => presses.next({buzzerType: 'serial', buzzerIds: ['b', 'a', 'b']});
    const focus = jasmine.createSpy('focus');
    component['teamInputs'] = {get: index => ({nativeElement: {focus: () => focus(index), select: () => undefined}})} as never;
    press();
    expect(focus).toHaveBeenCalledOnceWith(1);
    expect(component.getActiveCount()).toBe(2);
    component.teamsFormGroup.get('buzzer1').setValue('Bonn');
    component.setActive(component.rows[1], false);
    component.chooseBuzzerType('udp');
    press();
    expect(component.wrongType).toBeTrue();
    expect(component.getActiveCount()).toBe(0);
    component.chooseBuzzerType('serial');
    changeBuzzers([box('newA'), box('newB'), udp('01')]);
    presses.next({buzzerType: 'serial', buzzerIds: ['newB']});
    expect(component.rows[1].flash).toBeDefined();
    expect(component.getActiveCount()).toBe(1);
    expect(component.teamsFormGroup.get('buzzer1').value).toBe('Bonn');
    tick(3000);
    expect(component.rows[1].flash).toBeUndefined();
  }));

  it('[CU0306] Enter leaves only distinct nonblank team names', () => {
    buzzers = [box('a'), box('b')];
    create();
    component.rows.forEach(row => component.setActive(row, true));
    const blur = jasmine.createSpy('blur');
    const event = {target: {blur}, preventDefault: jasmine.createSpy()} as unknown as Event;
    for (const value of ['   ', 'Team 2', 'Bonn']) {
      component.teamsFormGroup.get('buzzer0').setValue(value);
      component.finishName(event, component.rows[0]);
      expect(blur).toHaveBeenCalledTimes(value === 'Bonn' ? 1 : 0);
    }
    expect(event.preventDefault).toHaveBeenCalledTimes(3);
  });

  it('[CU0307] closes before preparation and reopens after a failed start', async () => {
    buzzers = [box('a'), box('b'), box('c')];
    create();
    component.definition = {questions: [{}]} as never;
    component.picker = {prepare: async () => { throw Error('failed'); }} as never;
    component.setActive(component.rows[0], true);
    expect(component.canStart()).toBeFalse();
    component.setActive(component.rows[1], true);
    const attempt = component.start();
    expect(component.starting).toBeTrue();
    presses.next({buzzerType: 'serial', buzzerIds: ['c']});
    await attempt;
    expect(component.getActiveCount()).toBe(2);
    expect(component.canStart()).toBeTrue();
    expect(component.startFailed).toBeTrue();
    expect(registration.calls.allArgs()).toEqual([[true], [false], [true]]);
  });

  it('[CU0322] refuses direct preparation of a mixed draft before opening registration', async () => {
    registration = jasmine.createSpy('setTeamRegistration');
    const game = {useAsMaster: () => undefined, setTeamRegistration: registration, previewTeams: () => undefined};
    const storage = {
      getLocation: async () => ({id: 'box'}),
      getVersion: async () => ({rounds: [{mode: 'classic', name: 'Intro', questions: [{text: 'Hello'}]},
        {mode: 'jeopardy', name: 'Grid', tiles: [{questions: []}]}]})
    };
    component = new PrepareGameComponent(game as never, storage as never, null, null);
    component.navigation = {gameName: 'Draft', gameVersion: 2, locationId: 'box'};
    await component.ngOnInit();
    expect(component.error).toContain('Jeopardy');
    expect(component.canStart()).toBeFalse();
    expect(registration).not.toHaveBeenCalled();
  });
});
