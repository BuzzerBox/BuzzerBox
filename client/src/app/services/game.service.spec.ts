import { TestBed, fakeAsync, tick, discardPeriodicTasks } from '@angular/core/testing';
import {Router} from '@angular/router';
import {Subject, Subscription} from 'rxjs';

import { GameService } from './game.service';
import {WebSocketService} from './web-socket.service';
import {EGameStatesMaster} from '../master/enums/EGameStatesMaster';
import {
  EPacketTypes, Rounds, ISetRound, ISetQuestionPacket,
  IAvailableBuzzersPacket,
  IBuzzer,
  IGamePacket, ISetTeamRegistration, ITeamBuzzersPressed,
  IDataForScreenPacket,
  IMasterConnectionStatusPacket,
  IGameState,
  IRegisterMasterPacket,
  ISetLanguagePacket,
  ITeam,
  IUsbBuzzer,
  IUsbBuzzersPacket,
  IWebSocketMessage,
  PacketHelper
} from '../../../../shared/shared';
import {baseUrlMaster, pathsMaster} from '../master/paths-master';
import {LanguageService} from '../i18n/language.service';

describe('GameService', () => {
  let service: GameService;
  let sent: IWebSocketMessage[];
  let receive: (packet: IGamePacket) => void;
  let reconnects: Subject<void>;
  let router: jasmine.SpyObj<Router>;

  beforeEach(() => {
    sent = [];
    reconnects = new Subject<void>();
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    router.navigate.and.resolveTo(true);
    const webSocket = {
      send: (message: IWebSocketMessage) => { sent.push(message); return Promise.resolve(); },
      listen: (callback: (message: IGamePacket) => void) => { receive = callback; return Promise.resolve(new Subscription()); },
      observeReconnects: () => reconnects.asObservable()
    };
    TestBed.configureTestingModule({
      providers: [
        {provide: WebSocketService, useValue: webSocket},
        {provide: Router, useValue: router}
      ]
    });
    service = TestBed.inject(GameService);
  });

  const registrations = () => sent.filter(m => (m as IGamePacket).packetType === EPacketTypes.REGISTER_MASTER) as IRegisterMasterPacket[];

  const refuse = (isGameRunning: boolean) => receive({
    ...PacketHelper.makeResponsePacket(EPacketTypes.REGISTER_MASTER, false),
    isGameRunning
  } as IGamePacket);

  it('[CU0296] stops registering the master on reconnect after teardown', () => {
    service.useAsMaster();
    expect(registrations().length).toBe(1);

    TestBed.resetTestingModule();
    reconnects.next();
    expect(registrations().length).toBe(1);
  });

  it('[CU0003] keeps the master status for late screens, follows changes and clears it after the game', () => {
    service.useAsScreen();
    const snapshot = (masterConnected?: boolean) => receive({
      packetType: EPacketTypes.DATA_FOR_SCREEN, teams: [], questions: [], gameState: {}, masterConnected
    } as IDataForScreenPacket);
    const status = (connected: boolean) => receive({
      packetType: EPacketTypes.MASTER_CONNECTION_STATUS, connected
    } as IMasterConnectionStatusPacket);
    snapshot(false);
    const states: boolean[] = [];
    service.observeMasterConnected().subscribe(value => states.push(value));
    status(true);
    status(false);
    snapshot(); // older server
    status(false);
    receive({packetType: EPacketTypes.END_GAME});
    expect(states).toEqual([false, true, false, true, false, true]);
  });

  describe('the language', () => {
    const languagesSent = () => sent
      .filter(m => (m as IGamePacket).packetType === EPacketTypes.SET_LANGUAGE)
      .map(m => (m as ISetLanguagePacket).language);
    const setLanguage = (language: string) => receive({packetType: EPacketTypes.SET_LANGUAGE, language} as IGamePacket);

    afterEach(() => {
      localStorage.removeItem('buzzerbox.language');
      document.documentElement.lang = 'de';
    });

    it('[CU0181] tells the server the language of the master when it registers and when it changes', () => {
      service.useAsMaster();
      expect(languagesSent()).toEqual(['de']);
      service.setLanguage('en');
      expect(TestBed.inject(LanguageService).getLanguage()).toBe('en');
      expect(languagesSent()).toEqual(['de', 'en']);
    });

    it('[CU0182] only changes the language of a device that is not the master', () => {
      service.setLanguage('en');
      expect(TestBed.inject(LanguageService).getLanguage()).toBe('en');
      expect(languagesSent()).toEqual([]);
    });

    it('[CU0183] lets a screen follow the language of the master', () => {
      service.useAsScreen();
      setLanguage('en');
      expect(TestBed.inject(LanguageService).getLanguage()).toBe('en');
      setLanguage('xx');
      expect(TestBed.inject(LanguageService).getLanguage()).toBe('en');
      expect(languagesSent()).toEqual([]);
    });

    it('[CU0184] keeps the language of the master whatever the server sends', () => {
      service.useAsMaster();
      setLanguage('en');
      expect(TestBed.inject(LanguageService).getLanguage()).toBe('de');
    });
  });

  it('[CU0185] shows a refused master the page about the other master', () => {
    service.useAsMaster();
    refuse(true);
    expect(service.getGameState()).toBe(EGameStatesMaster.REJECTED);
    expect(service.getMasterRejection()).toEqual({isGameRunning: true, takenOver: false});
    expect(router.navigate).toHaveBeenCalledWith([baseUrlMaster + pathsMaster.masterAlreadyRegistered]);
  });

  it('[CU0186] lets a refused master try again by itself after the server closed its connection', fakeAsync(() => {
    service.useAsMaster();
    refuse(false);
    reconnects.next();
    expect(registrations().length).toBe(1);
    tick(3000);
    expect(registrations().length).toBe(2);
    expect(registrations()[1].takeOver).toBeUndefined();
    receive(PacketHelper.makeResponsePacket(EPacketTypes.REGISTER_MASTER, true));
    expect(service.getGameState()).toBe(EGameStatesMaster.MASTER_ACCEPTED);
    expect(service.getMasterRejection()).toBeNull();
    discardPeriodicTasks();
  }));

  it('[CU0187] takes over, also when registering again after a reconnect', () => {
    service.useAsMaster();
    refuse(true);
    service.registerAgainAsMaster(true);
    expect(registrations()[1].takeOver).toBeTrue();
    // the request went out while the connection was down: the reconnect sends it again and must take over as well
    reconnects.next();
    expect(registrations()[2].takeOver).toBeTrue();
    receive(PacketHelper.makeResponsePacket(EPacketTypes.REGISTER_MASTER, true));
    service.registerAgainAsMaster();
    expect(registrations().length).toBe(3);
  });

  describe('the master PIN', () => {
    const refuseForPin = (pinRefusal: string, retryAfterSeconds?: number) => receive({
      ...PacketHelper.makeResponsePacket(EPacketTypes.REGISTER_MASTER, false),
      isGameRunning: false,
      pinRefusal,
      retryAfterSeconds
    } as IGamePacket);

    afterEach(() => localStorage.removeItem('buzzerbox-master-token'));

    it('[CU0188] asks for the PIN instead of trying again by itself', fakeAsync(() => {
      service.useAsMaster();
      refuseForPin('required');
      expect(service.getGameState()).toBe(EGameStatesMaster.REJECTED);
      expect(service.getMasterRejection().pinRefusal).toBe('required');
      reconnects.next();
      tick(20000);
      expect(registrations().length).toBe(1);
    }));

    it('[CU0189] sends the PIN once, and takes over if that was what it was asked for', () => {
      service.useAsMaster();
      refuse(true);
      service.registerAgainAsMaster(true);
      refuseForPin('required');
      expect(service.getMasterRejection().wantsTakeOver).toBeTrue();
      service.registerWithPin('2468');
      expect(registrations()[2].pin).toBe('2468');
      expect(registrations()[2].takeOver).toBeTrue();
      refuseForPin('tooManyAttempts', 60);
      expect(service.getMasterRejection().retryAfterSeconds).toBe(60);
      service.registerWithPin('1357');
      receive(PacketHelper.makeResponsePacket(EPacketTypes.REGISTER_MASTER, true));
      // a reconnect after that doesn't send it again
      reconnects.next();
      expect(registrations()[4].pin).toBeUndefined();
    });

    it('[CU0190] keeps the master token and sends it when it registers again, until the server no longer knows it', () => {
      service.useAsMaster();
      receive({packetType: EPacketTypes.MASTER_ACCESS, token: 'abc'} as IGamePacket);
      expect(service.getMasterToken()).toBe('abc');
      expect(localStorage.getItem('buzzerbox-master-token')).toBe('abc');
      receive(PacketHelper.makeResponsePacket(EPacketTypes.REGISTER_MASTER, true));
      reconnects.next();
      expect(registrations()[1].masterToken).toBe('abc');
      refuseForPin('required');
      expect(service.getMasterToken()).toBeNull();
      expect(localStorage.getItem('buzzerbox-master-token')).toBeNull();
    });
  });

  it('[CU0191] sends the same device ID with every registration', () => {
    service.useAsMaster();
    refuse(false);
    service.registerAgainAsMaster();
    const ids = registrations().map(r => r.masterId);
    expect(ids[0]).toBeTruthy();
    expect(ids[1]).toBe(ids[0]);
    expect(localStorage.getItem('buzzerbox-master-id')).toBe(ids[0]);
  });

  it('[CU0192] stops taking over once it joined the running game', () => {
    service.useAsMaster();
    refuse(true);
    service.registerAgainAsMaster(true);
    // a running game is answered with this packet, not with a response
    receive({packetType: EPacketTypes.NEW_MASTER_ACCEPTED, teams: [], questions: [], currentGameState: null} as IGamePacket);
    expect(service.getGameState()).toBe(EGameStatesMaster.READY_TO_START);
    service.resetServer();
    reconnects.next();
    expect(registrations()[2].takeOver).toBeUndefined();
  });

  const startGamePackets = () => sent.filter(m => (m as IGamePacket).packetType === EPacketTypes.START_GAME);

  it('[CU0193] starts the game right after it was set up, and then shows the play page', () => {
    service.useAsMaster();
    receive(PacketHelper.makeResponsePacket(EPacketTypes.REGISTER_MASTER, true));
    receive({packetType: EPacketTypes.PRESETUP_AVAILABLE_INFO, availableBuzzers: []} as IGamePacket);
    service.setupGame([], []);
    receive(PacketHelper.makeResponsePacket(EPacketTypes.SETUP_GAME, true));
    expect(startGamePackets().length).toBe(1);
    receive(PacketHelper.makeResponsePacket(EPacketTypes.START_GAME, true));
    expect(service.getGameState()).toBe(EGameStatesMaster.PLAYING);
    expect(router.navigate).toHaveBeenCalledWith([baseUrlMaster + pathsMaster.play]);
  });

  it('[CU0194] goes on with the running game right after rejoining it', () => {
    service.useAsMaster();
    receive({packetType: EPacketTypes.NEW_MASTER_ACCEPTED, teams: [], questions: [], currentGameState: null} as IGamePacket);
    expect(startGamePackets().length).toBe(1);
  });

  it('[CU0195] waits longer after every refusal, up to a maximum', fakeAsync(() => {
    service.useAsMaster();
    const waits: number[] = [];
    for (let i = 0; i < 5; i++) {
      refuse(false);
      reconnects.next();
      const before = registrations().length;
      let waited = 0;
      while (registrations().length === before) {
        tick(1000);
        waited += 1000;
      }
      waits.push(waited);
    }
    expect(waits).toEqual([3000, 6000, 12000, 15000, 15000]);
  }));

  it('[CU0196] does not try again by itself while the user decides whether to take over', fakeAsync(() => {
    service.useAsMaster();
    refuse(true);
    reconnects.next();
    service.pauseMasterRetry(true);
    tick(20000);
    expect(registrations().length).toBe(1);
    service.registerAgainAsMaster(true);
    service.pauseMasterRetry(false);
    expect(registrations().length).toBe(2);
    expect(registrations()[1].takeOver).toBeTrue();
    tick(20000);
    expect(registrations().length).toBe(2);
  }));

  it('[CU0197] drops the storage token when it was taken over from', () => {
    service.useAsMaster();
    receive(PacketHelper.makeResponsePacket(EPacketTypes.REGISTER_MASTER, true));
    receive({packetType: EPacketTypes.STORAGE_ACCESS, token: 'secret'} as IGamePacket);
    expect(service.getStorageToken()).toBe('secret');
    receive({packetType: EPacketTypes.MASTER_TAKEN_OVER});
    expect(service.getStorageToken()).toBeNull();
  });

  it('[CU0198] does not try to get back in by itself after it was taken over from', fakeAsync(() => {
    service.useAsMaster();
    receive(PacketHelper.makeResponsePacket(EPacketTypes.REGISTER_MASTER, true));
    receive({packetType: EPacketTypes.MASTER_TAKEN_OVER});
    expect(service.getGameState()).toBe(EGameStatesMaster.REJECTED);
    expect(service.getMasterRejection().takenOver).toBeTrue();
    reconnects.next();
    tick(10000);
    expect(registrations().length).toBe(1);
  }));

  describe('with buzzers plugged in over USB', () => {
    it('[CU0199] remembers the latest list, also for pages that open later', () => {
      receive({packetType: EPacketTypes.USB_BUZZERS, buzzers: [{path: '/dev/ttyACM0', state: 'detected', macAddress: 'AA:BB:CC:DD:EE:01'}]} as IUsbBuzzersPacket);
      let seen: IUsbBuzzer[] = [];
      service.observeUsbBuzzers().subscribe(buzzers => seen = buzzers);
      expect(seen.map(b => b.state)).toEqual(['detected']);
      receive({packetType: EPacketTypes.USB_BUZZERS, buzzers: []} as IUsbBuzzersPacket);
      expect(seen).toEqual([]);
    });

    it('[CU0200] asks the server to adopt one', () => {
      service.adoptUsbBuzzer('/dev/ttyACM0');
      expect(sent).toContain(jasmine.objectContaining({packetType: EPacketTypes.ADOPT_USB_BUZZER, path: '/dev/ttyACM0'}));
    });
  });

  describe('with UDP buzzers', () => {
    const box = (id: string): IBuzzer => ({id, keyBind: '', byteBind: '', type: 'serial'});
    const udp = (mac: string, online = true): IBuzzer => ({id: 'udp:' + mac, keyBind: '', byteBind: '', type: 'udp', online});

    const accept = (availableBuzzers: IBuzzer[]) => {
      service.useAsMaster();
      receive(PacketHelper.makeResponsePacket(EPacketTypes.REGISTER_MASTER, true));
      receive({packetType: EPacketTypes.PRESETUP_AVAILABLE_INFO, availableBuzzers} as IGamePacket);
    };

    it('[CU0311] remaps saved lockouts independently of marks and drops missing buzzers', () => {
      accept([box('new0'), udp('02')]);
      const saved = [
        {name: 'Box', buzzerId: 'old0', teamId: 'old0', buzzerIndex: 0},
        {name: 'Radio', buzzerId: 'udp:02', teamId: 'udp:02', buzzerIndex: 2}
      ];
      const state = {lockedOutTeamIds: ['old0', 'udp:02', 'missing']} as IGameState;
      const mapped = service.mapTeamsToBuzzers(saved, state);
      expect(mapped.gameState.lockedOutTeamIds).toEqual(['new0', 'udp:02']);
      expect(state.lockedOutTeamIds).toEqual(['old0', 'udp:02', 'missing']);
      const solved = service.mapTeamsToBuzzers(saved, {...state, markedTeamIds: ['old0'], gradedTeamId: 'old0', lockedOutTeamIds: ['udp:02']});
      expect(solved.gameState.gradedTeamId).toBe('new0');
      expect(solved.gameState.markedTeamIds).toEqual(['new0']);
      expect(solved.gameState.lockedOutTeamIds).toEqual(['udp:02']);
    });

    it('[CU0201] takes the buzzers the server found later and tells about them', () => {
      accept([box('b0'), box('b1')]);
      const seen: IBuzzer[][] = [];
      service.observeAvailableBuzzers().subscribe(buzzers => seen.push(buzzers));
      receive({packetType: EPacketTypes.AVAILABLE_BUZZERS, availableBuzzers: [box('b0'), box('b1'), udp('01')]} as IAvailableBuzzersPacket);
      expect(service.getAvailableBuzzers().map(b => b.id)).toEqual(['b0', 'b1', 'udp:01']);
      expect(seen.length).toBe(1);
    });

    it('[CU0202] puts a saved team back on its UDP buzzer by ID, wherever that buzzer is now', () => {
      // the buzzers were found in another order than when the game was saved
      accept([box('new0'), box('new1'), udp('02'), udp('01', false)]);
      const saved: ITeam[] = [
        {name: 'Box', buzzerId: 'old0', teamId: 'old0', buzzerIndex: 0},
        {name: 'Funk', buzzerId: 'udp:01', teamId: 'udp:01', buzzerIndex: 2}
      ];
      const mapped = service.mapTeamsToBuzzers(saved, {markedTeamIds: ['udp:01']} as IGameState);
      expect(mapped.teams.map(t => [t.name, t.buzzerId, t.buzzerIndex])).toEqual([['Box', 'new0', 0], ['Funk', 'udp:01', 3]]);
      expect(mapped.gameState.markedTeamIds).toEqual(['udp:01']);
    });

    it('[CU0203] gives the teams of a new game the colors of their buzzers, as on the screens', () => {
      accept([{...udp('AA:BB:CC:DD:EE:01'), color: '#fdd835'}, {...udp('AA:BB:CC:DD:EE:02'), color: '#1e88e5'}, udp('AA:BB:CC:DD:EE:03')]);
      const teams: ITeam[] = [
        {name: 'Gelb', buzzerId: 'udp:AA:BB:CC:DD:EE:01', teamId: 'udp:AA:BB:CC:DD:EE:01', buzzerIndex: 0},
        {name: 'Blau', buzzerId: 'udp:AA:BB:CC:DD:EE:02', teamId: 'udp:AA:BB:CC:DD:EE:02', buzzerIndex: 1},
        // a color it had before, while its buzzer has none now
        {name: 'Ohne', buzzerId: 'udp:AA:BB:CC:DD:EE:03', teamId: 'udp:AA:BB:CC:DD:EE:03', buzzerIndex: 2, color: '#e53935'}
      ];
      service.setGameData(teams, []);
      expect(service.getTeams().map(team => [team.name, team.color])).toEqual([['Gelb', '#fdd835'], ['Blau', '#1e88e5'], ['Ohne', undefined]]);
    });

    it('[CU0204] drops a saved team whose UDP buzzer is not there, and keeps teams of the box off UDP buzzers', () => {
      accept([box('new0'), box('new1'), udp('02')]);
      const saved: ITeam[] = [
        {name: 'Funk', buzzerId: 'udp:01', teamId: 'udp:01', buzzerIndex: 2},
        // saved with a config that had three buzzers of the box
        {name: 'Box 3', buzzerId: 'old2', teamId: 'old2', buzzerIndex: 2}
      ];
      expect(service.mapTeamsToBuzzers(saved).teams).toEqual([]);
    });
  });

  it('[CU0308] reopens empty registration after acceptance and drops stale presses', () => {
    service.useAsMaster();
    const accept = () => receive(PacketHelper.makeResponsePacket(EPacketTypes.REGISTER_MASTER, true));
    accept();
    service.setTeamRegistration(true);
    const phases = () => sent.filter(m => (m as IGamePacket).packetType === EPacketTypes.SET_TEAM_REGISTRATION) as ISetTeamRegistration[];
    const first = phases()[0].registrationId;
    reconnects.next();
    expect(phases().length).toBe(1);
    accept();
    const second = phases()[1].registrationId;
    expect(second).not.toBe(first);
    const presses: number[] = [];
    service.teamPresses.subscribe(p => presses.push(p.registrationId));
    const press = (registrationId: number) => receive({packetType: EPacketTypes.TEAM_BUZZERS_PRESSED,
      registrationId, buzzerType: 'serial', buzzerIds: ['a']} as ITeamBuzzersPressed);
    press(first);
    press(second);
    service.setTeamRegistration(false);
    press(second);
    expect(presses).toEqual([second]);
    reconnects.next();
    accept();
    expect(phases().map(p => p.open)).toEqual([true, true, false]);
  });

  it('[CU0321] changes rounds only after server confirmation and ignores delayed navigation', async () => {
    service.useAsMaster();
    const first = Rounds.legacy([{text: 'First', answers: [], show: false}]);
    const second = {...first, id: 'second', name: 'Final', questions: [{...first.questions[0], id: 'q2', text: 'Next'}]};
    const rounds = [first, second];
    const state = {markedTeamIds: []} as IGameState;
    Rounds.init(state, rounds, 'question');
    await service.setupGame([], first.questions, state, false, undefined, false, undefined, undefined, undefined, rounds);
    service.advanceRound();
    const request = sent.at(-1) as ISetRound;
    expect(request.targetId).toBe('second');
    expect(request.navigation).toEqual(Rounds.context(state));
    expect(service.activeRound).toBe(first);
    const pause = structuredClone(state);
    pause.roundProgress[0].completed = true;
    pause.currentRoundId = 'second';
    pause.phase = 'intermission';
    pause.navigationRevision = 1;
    const confirmation = {...request, state: pause};
    receive(confirmation);
    expect(service.activeRound).toBe(second);
    service.beginGame();
    const start = sent.at(-1) as ISetQuestionPacket;
    expect(start.targetId).toBe('q2');
    expect(service.getGameStateData().phase).toBe('intermission');
    const active = structuredClone(pause);
    active.phase = 'question';
    active.roundProgress[1].currentQuestionId = 'q2';
    active.navigationRevision++;
    receive({...start, state: active} as ISetQuestionPacket);
    receive(confirmation);
    expect(service.getGameStateData().phase).toBe('question');
    expect(service.hasPreviousQuestion()).toBeFalse();
    expect(service.getCurrentQuestion().text).toBe('Next');
  });
});
