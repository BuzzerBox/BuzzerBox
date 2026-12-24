import {Rounds, IRound, ISetRound, classicRules, boardProgress, IBoardUpdate, BoardCommand, boardRules} from '../../../../shared/shared';
import {IDisplayTheme, IThemeSnapshot} from '../../../../shared/interfaces/IScreenDesign';
import {inject, Injectable, OnDestroy} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {WebSocketService} from './web-socket.service';
import {
  IAutosaveInfoPacket,
  IGameStorageRef,
  EAnswerStates,
  EMediaStates,
  EPacketTypes,
  EGradeResults,
  EQuestionAnswerStates,
  GameStateHelper,
  IAnswer,
  IAnswerSetStatePacket,
  IDataForScreenPacket,
  IEndGamePacket,
  IGamePacket,
  IGameState,
  IGradeAnswerPacket,
  IInstallUpdatePacket,
  IKeypressOnScreenPacket,
  IMarkTeamPacket,
  IMediaQuestionState,
  IMediaVolume,
  INewMasterAccepted,
  IPresetupAvailableInfoPacket,
  IQuestion,
  IRegisterMasterPacket,
  IRegisterScreenPacket,
  IResetServerPacket,
  IResponsePacket,
  ISetBuzzerLockPacket,
  ISetMediaVolumePacket,
  ISetQuestionPacket,
  ISetupPacket,
  IStartGamePacket,
  IStorageAccessPacket,
  IMasterAccessPacket,
  IMasterConnectionStatusPacket,
  TMasterPinRefusal,
  ITeam,
  ITeamSetPointsPacket,
  IUpdateInfoPacket,
  IUpdateMediaStatePacket,
  IUpdateTeamsPacket,
  IBuzzer,
  IAvailableBuzzersPacket,
  IUsbBuzzer,
  IUsbBuzzersPacket,
  IAdoptUsbBuzzerPacket,
  IBoxSettingsPacket,
  ISaveBoxSettingsPacket,
  IAddSshKeyPacket,
  IRemoveSshKeyPacket,
  ISetLanguagePacket,
  ISetActiveExtensionPacket,
  IPreviewTeam,
  IPreviewTeamsPacket, ISetTeamRegistration, ITeamBuzzersPressed,
  ITeamLockoutsChanged, IUnlockTeams,
  TLanguage,
  BuzzerHelper,
  ModesHelper,
  PacketHelper,
  IScoring,
  ScoringHelper
} from '../../../../shared/shared';
import {BehaviorSubject, Observable, ReplaySubject, Subject, Subscription} from 'rxjs';
import {Router} from '@angular/router';
import {EGameStatesMaster} from '../master/enums/EGameStatesMaster';
import {Logger} from '../helper/logger';
import {baseUrlMaster, pathsMaster} from '../master/paths-master';
import {TeamHelper} from '../helper/team.helper';
import * as Uuid from 'uuid';
import {baseUrlScreen, pathsScreen} from '../screen/paths-screen';
import {CLIENT_EXTENSION_LIST, ExtensionModeHelper} from '../extensions/extension-modes';
import {ConfigService} from './config.service';
import {LanguageService} from '../i18n/language.service';
import {tn} from '../i18n/i18n';

export type ZeroVoidCallback = () => void;

/**
 * Why the server does not let this device be the master, see EGameStatesMaster.REJECTED
 */
export interface IMasterRejection {
  // the other master is in a game, not just setting one up
  isGameRunning: boolean;
  // the other device took over from this one, which then doesn't try to get back in by itself
  takenOver: boolean;
  // the box wants the master PIN, see MasterAccessHelper; this device then waits for it instead of trying again
  pinRefusal?: TMasterPinRefusal;
  // with 'tooManyAttempts': how long until the next PIN may be tried
  retryAfterSeconds?: number;
  // whether the PIN was asked for taking over, which entering it then does
  wantsTakeOver?: boolean;
}

// how long a refused master waits before it tries again, which lets it in once the other master is gone; the wait
// doubles with every refusal up to the maximum, so a device left on that page doesn't keep the box busy
const MASTER_RETRY_DELAY_MS = 3000;
const MASTER_RETRY_MAX_DELAY_MS = 15000;
// where the browser keeps the ID that tells the server it is the same device, see IRegisterMasterPacket.masterId
const MASTER_ID_STORAGE_KEY = 'buzzerbox-master-id';
// where the browser keeps the master token, which lets it back in without the PIN, see IMasterAccessPacket
const MASTER_TOKEN_STORAGE_KEY = 'buzzerbox-master-token';

@Injectable({
  providedIn: 'root'
})
export class GameService implements OnDestroy {
  // private webSocketService: WebSocketService;
  private webSocketListenSubscription: Promise<Subscription>;
  // private webSocketListenSubscription: Subscription;
  private currentGameStateInAutomaton: EGameStatesMaster;
  private previousGameStateInAutomaton: EGameStatesMaster;
  private teams: ITeam[];
  private questions: IQuestion[];
  public rounds: IRound[] = [];
  private currentGameState: IGameState;
  private presetupData: IPresetupAvailableInfoPacket;
  // see hasAnalogBuzzers()
  private analogBuzzers = true;
  private initedAsMaster = false;
  private initedAsScreen = false;
  private screenId: string = null;
  private isScreenDataAvailable = false;
  // the master gets these too, when grading reveals the correct answers
  private answerSetStatePacketSubject = new Subject<IAnswerSetStatePacket>();
  private gradeAnswerSubject = new Subject<IGradeAnswerPacket>();
  private gradingRequestSubject = new Subject<void>();
  private cbUpdateCurrentQuestion: ZeroVoidCallback;
  private cbEndGame: ZeroVoidCallback;
  private markTeamSubject: Subject<IMarkTeamPacket>;
  private setBuzzerLockSubject: Subject<ISetBuzzerLockPacket>;
  private updateMediaStateSubject = new ReplaySubject<IUpdateMediaStatePacket>(1);
  private mediaVolumeSubject = new ReplaySubject<IMediaVolume>(1);
  private updateInfoSubject = new ReplaySubject<IUpdateInfoPacket>(1);
  private installUpdateResponseSubject = new Subject<IResponsePacket>();
  // the box's settings (buzzerbox.txt), which the master asks for, and the answers to saving them or restarting the box
  private boxSettingsSubject = new ReplaySubject<IBoxSettingsPacket>(1);
  private boxSettingsResponseSubject = new Subject<IResponsePacket>();
  // the token for the storage API, which the server gives the master only
  private storageTokenSubject = new BehaviorSubject<string | null>(null);
  private autosaveInfoSubject = new ReplaySubject<IAutosaveInfoPacket>(1);
  // whenever the buzzers that teams can be put on change, e.g. a UDP buzzer was found
  private availableBuzzersSubject = new Subject<IBuzzer[]>();
  // the wireless buzzers plugged into the box over USB
  private usbBuzzersSubject = new BehaviorSubject<IUsbBuzzer[]>([]);
  private masterRejection: IMasterRejection | null = null;
  private masterRetryTimer: ReturnType<typeof setTimeout> | null = null;
  // refusals since the last time the user asked to try again, which the wait before the next try depends on
  private masterRetryCount = 0;
  // while the user decides whether to take over, see pauseMasterRetry()
  private masterRetryPaused = false;
  private readonly masterId = GameService.loadMasterId();
  // registering again after a reconnect has to take over as well, see registerMaster()
  private takeOverRequested = false;
  // the master token of this device, see IMasterAccessPacket
  private masterTokenSubject = new BehaviorSubject<string | null>(GameService.loadMasterToken());
  // the master PIN the user entered, sent with the next registration only
  private pendingPin: string | undefined;
  // the extension whose mode is on, as the server says, or null for the quiz; see IClientExtensionMode
  private activeExtensionSubject = new BehaviorSubject<string | null>(null);
  // the modes the box runs as the server says (ISetActiveExtensionPacket.modes), or null for every mode of the build
  private serverModes: string[] | null = null;
  // the teams before a game: for the master the ones it sent last, for a screen the ones the server sent, see
  // IPreviewTeamsPacket
  private readonly displayTheme = new BehaviorSubject<IDisplayTheme>({themeId: 'studio'});
  private previewDisplay?: IDisplayTheme;

  public observeDisplayTheme(): Observable<IDisplayTheme> {
    return this.displayTheme.asObservable();
  }

  private registrationSequence = 0;
  private registrationId: number | null = null;
  public readonly teamPresses = new Subject<ITeamBuzzersPressed>();
  public readonly setupFailed = new Subject<void>();

  public setTeamRegistration(open: boolean): void {
    if (!open && this.registrationId === null) {
      return;
    }
    const registrationId = open ? ++this.registrationSequence : this.registrationId;
    this.registrationId = open ? registrationId : null;
    this.webSocketService.send<ISetTeamRegistration>({packetType: EPacketTypes.SET_TEAM_REGISTRATION, open, registrationId});
  }

  private previewTeamsSubject = new BehaviorSubject<IPreviewTeam[]>([]);
  private masterConnectedSubject = new BehaviorSubject(true);
  private readonly extensions = inject(CLIENT_EXTENSION_LIST);

  constructor(
    private webSocketService: WebSocketService,
    private router: Router,
    private config: ConfigService,
    private language: LanguageService
  ) {
    this.webSocketListenSubscription = this.webSocketService.listen(this.onMessage.bind(this));
    this.webSocketService.observeReconnects()
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.onReconnected());
    this.markTeamSubject = new Subject<IMarkTeamPacket>();
    this.teams = [];
    this.questions = [];
    this.rounds = [];
  }

  public useAsMaster(): void {
    if (!this.initedAsMaster && !this.initedAsScreen) {
      this.setNewGameState(EGameStatesMaster.STARTING);
      this.registerMaster();
      this.initedAsMaster = true;
    }
  }

  public useAsScreen(): void {
    if (!this.initedAsScreen && !this.initedAsMaster) {
      this.screenId = Uuid.v4();
      this.registerScreen();
      this.initedAsScreen = true;
    }
  }

  /**
   * Checks whether the data for a screen is completely available
   */
  public dataAvailable(): boolean {
    return this.isScreenDataAvailable;
  }

  /**
   * The server dropped this client with the lost connection, so it has to join again
   */
  private onReconnected(): void {
    if (this.isUsedAsScreen()) {
      // the game may have changed or even be gone meanwhile; a fresh start of the screen shows what is there now
      window.location.reload();
    } else if (this.initedAsMaster) {
      switch (this.currentGameStateInAutomaton) {
        case EGameStatesMaster.STARTING:
        case EGameStatesMaster.MASTER_ACCEPTED:
        case EGameStatesMaster.RECEIVED_PRESETUP_DATA:
          // no game was set up yet, so registering again keeps what was entered in the setup so far
          this.registerMaster();
          break;
        case EGameStatesMaster.REJECTED:
          // the server closes the connection of a refused master; trying again lets it in once the other master is gone
          this.scheduleMasterRetry();
          break;
        default:
          // the server keeps a running game for a master that rejoins, which a reload does
          window.location.reload();
          break;
      }
    }
  }

  private registerMaster(): void {
    // the box has no clock it can rely on, see ClockService
    this.webSocketService.send<IRegisterMasterPacket>({
      packetType: EPacketTypes.REGISTER_MASTER,
      clientTime: Date.now(),
      masterId: this.masterId,
      takeOver: this.takeOverRequested || undefined,
      masterToken: this.masterTokenSubject.value ?? undefined,
      pin: this.pendingPin
    });
    // the screens follow the master's language; a refused master's packet is ignored
    this.sendLanguage();
  }

  /**
   * As the master, shows the teams on the screens while they are entered, before the game is set up; an empty list
   * takes them off again
   */
  public previewTeams(teams: IPreviewTeam[], display?: IDisplayTheme): void {
    if (!this.initedAsMaster || (JSON.stringify(teams) === JSON.stringify(this.previewTeamsSubject.value)
        && JSON.stringify(display) === JSON.stringify(this.previewDisplay))) {
      return;
    }
    this.previewDisplay = display;
    this.previewTeamsSubject.next(teams);
    this.sendPreviewTeams();
  }

  private sendPreviewTeams(): void {
    this.webSocketService.send<IPreviewTeamsPacket>({packetType: EPacketTypes.PREVIEW_TEAMS, teams: this.previewTeamsSubject.value, display: this.previewDisplay});
  }

  /**
   * As a screen, the teams the master is entering before the game, see IPreviewTeamsPacket
   */
  public observePreviewTeams(): Observable<IPreviewTeam[]> {
    return this.previewTeamsSubject.asObservable();
  }

  /**
   * Changes the language of this device, and as the master also of the screens
   */
  public setLanguage(language: TLanguage): void {
    this.language.setLanguage(language);
    if (this.initedAsMaster) {
      this.sendLanguage();
    }
  }

  /**
   * The extension whose mode is on, or null for the quiz
   */
  public getActiveExtension(): string | null {
    return this.activeExtensionSubject.value;
  }

  /**
   * The modes the box runs (MODES of buzzerbox.txt, see ModesHelper), in their order: ModesHelper.QUIZ for the quiz,
   * and extension IDs. Every mode of this build, the quiz first, until the server says otherwise.
   */
  public getModes(): string[] {
    return this.serverModes ?? [ModesHelper.QUIZ, ...this.extensions.filter(extension => extension.mode != null).map(extension => extension.id)];
  }

  /**
   * Whether the box runs the quiz. Without it, the master has no home page, and a mode's pages leave out their way back
   * to the quiz.
   */
  public isQuizEnabled(): boolean {
    return this.getModes().includes(ModesHelper.QUIZ);
  }

  public observeActiveExtension(): Observable<string | null> {
    return this.activeExtensionSubject.asObservable();
  }

  /**
   * As the master, switches an extension's mode on, or back to the quiz (null). The server only takes it while no
   * game is set up, and then sends it to the master and the screens, which show the mode's pages.
   */
  public setActiveExtension(extensionId: string | null): void {
    if (this.initedAsMaster) {
      this.webSocketService.send<ISetActiveExtensionPacket>({packetType: EPacketTypes.SET_ACTIVE_EXTENSION, extensionId});
    }
  }

  private handleSetActiveExtensionPacket(packet: ISetActiveExtensionPacket): void {
    const extensionId = packet.extensionId ?? null;
    this.serverModes = packet.modes ?? null;
    if (extensionId === this.activeExtensionSubject.value) {
      return;
    }
    this.activeExtensionSubject.next(extensionId);
    // straight to the page, since the router ignores a navigation to the page it shows, so a guard wouldn't run; a
    // mode this build doesn't know shows the quiz's pages
    const mode = ExtensionModeHelper.getMode(this.extensions, extensionId);
    if (this.initedAsMaster && this.currentGameStateInAutomaton === EGameStatesMaster.RECEIVED_PRESETUP_DATA) {
      this.redirect(baseUrlMaster + (mode != null ? ExtensionModeHelper.getPaths(mode.masterRoutes)[0] : pathsMaster.home));
    } else if (this.initedAsScreen) {
      this.redirect(baseUrlScreen + (mode != null ? ExtensionModeHelper.getPaths(mode.screenRoutes)[0] : pathsScreen.main));
    }
  }

  private sendLanguage(): void {
    this.webSocketService.send<ISetLanguagePacket>({
      packetType: EPacketTypes.SET_LANGUAGE,
      language: this.language.getLanguage()
    });
  }

  /**
   * The same in every tab and after a reload, as long as the browser keeps it
   */
  private static loadMasterId(): string {
    try {
      let id = localStorage.getItem(MASTER_ID_STORAGE_KEY);
      if (!id) {
        id = Uuid.v4();
        localStorage.setItem(MASTER_ID_STORAGE_KEY, id);
      }
      return id;
    } catch {
      // without storage, a reload counts as another device, which has to take over a running game
      return Uuid.v4();
    }
  }

  private static loadMasterToken(): string | null {
    try {
      return localStorage.getItem(MASTER_TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  private setMasterToken(token: string | null): void {
    this.masterTokenSubject.next(token);
    try {
      if (token != null) {
        localStorage.setItem(MASTER_TOKEN_STORAGE_KEY, token);
      } else {
        localStorage.removeItem(MASTER_TOKEN_STORAGE_KEY);
      }
    } catch {
      // without storage, a reload needs the PIN again
    }
  }

  /**
   * The master token of this device, or null until the server accepted it as the master. Extension pages send it to
   * their own server, which checks it with the game server, see MasterAccessHelper.
   */
  public getMasterToken(): string | null {
    return this.masterTokenSubject.value;
  }

  public observeMasterToken(): Observable<string | null> {
    return this.masterTokenSubject.asObservable();
  }

  /**
   * For a master the box refused for the master PIN: tries again with the PIN the user entered, and takes over if that
   * is what the PIN was asked for
   */
  public registerWithPin(pin: string): void {
    this.pendingPin = pin;
    this.registerAgainAsMaster(!!this.masterRejection?.wantsTakeOver);
  }

  /**
   * For a refused master: tries to become the master again, or takes over from the master that is connected
   */
  public registerAgainAsMaster(takeOver = false): void {
    this.masterRetryCount = 0;
    this.tryAgainAsMaster(takeOver);
  }

  private tryAgainAsMaster(takeOver: boolean): void {
    if (this.currentGameStateInAutomaton !== EGameStatesMaster.REJECTED) {
      return;
    }
    this.clearMasterRetry();
    this.takeOverRequested = takeOver;
    this.setNewGameState(EGameStatesMaster.STARTING);
    this.registerMaster();
  }

  /**
   * Stops a refused master from trying again by itself while the user decides whether to take over; a retry would
   * leave the refused state in the meantime, and the takeover would then go nowhere
   */
  public pauseMasterRetry(paused: boolean): void {
    this.masterRetryPaused = paused;
    if (paused) {
      this.clearMasterRetry();
    } else {
      this.scheduleMasterRetry();
    }
  }

  private scheduleMasterRetry(): void {
    this.clearMasterRetry();
    if (this.currentGameStateInAutomaton !== EGameStatesMaster.REJECTED || this.masterRejection?.takenOver || this.masterRejection?.pinRefusal
      || this.masterRetryPaused) {
      return;
    }
    const delay = Math.min(MASTER_RETRY_DELAY_MS * 2 ** this.masterRetryCount, MASTER_RETRY_MAX_DELAY_MS);
    this.masterRetryCount++;
    this.masterRetryTimer = setTimeout(() => this.tryAgainAsMaster(false), delay);
  }

  private clearMasterRetry(): void {
    clearTimeout(this.masterRetryTimer);
    this.masterRetryTimer = null;
  }

  public getMasterRejection(): IMasterRejection | null {
    return this.masterRejection;
  }

  private onMessage(message: IGamePacket): void {
    Logger.log('Got new websocket message', message);
    if (message == null) {
      // ignore
      return;
    }
    switch (message.packetType) {
      case EPacketTypes.RESPONSE_PACKET:
        this.handleResponsePackets(message as IResponsePacket);
        break;
      case EPacketTypes.PRESETUP_AVAILABLE_INFO:
        this.handlePresetupAvailableInfo(message as IPresetupAvailableInfoPacket);
        break;
      case EPacketTypes.NEW_MASTER_ACCEPTED:
        this.handleNewMasterAcceptedPacket(message as INewMasterAccepted);
        break;
      case EPacketTypes.DATA_FOR_SCREEN:
        this.handleDataForScreenPacket(message as IDataForScreenPacket);
        break;
      case EPacketTypes.MASTER_CONNECTION_STATUS:
        if (this.isUsedAsScreen()) {
          this.masterConnectedSubject.next((message as IMasterConnectionStatusPacket).connected);
        }
        break;
      case EPacketTypes.TEAM_SET_POINTS:
        this.handleTeamSetPointsPacket(message as ITeamSetPointsPacket);
        break;
      case EPacketTypes.ANSWER_SET_STATE:
        this.handleAnswerSetStatePacket(message as IAnswerSetStatePacket);
        break;
      case EPacketTypes.BOARD_STATE: {
        const {state, question} = message as IBoardUpdate;
        if (!this.currentGameState || state.navigationRevision < this.currentGameState.navigationRevision) { break; }
        const previous = this.getCurrentQuestion();
        this.currentGameState = state;
        // Keep the same question instance across buzzes. Recreating the media player restarts playback.
        if (previous?.id !== question?.id || !question) {
          this.questions = question ? [question] : [];
          this.cbUpdateCurrentQuestion?.();
        } else if (this.board?.solutionRevealed) {
          Object.assign(previous, question);
        }
        this.updateMediaStateSubject.next({packetType: EPacketTypes.UPDATE_MEDIA_STATE,
          mediaQuestionState: state.mediaQuestionState});
        break;
      }
      case EPacketTypes.SET_ROUND:
      case EPacketTypes.SET_QUESTION:
        this.handleSetQuestionPacket(message as ISetQuestionPacket);
        break;
      case EPacketTypes.END_GAME:
        this.handleEndGamePacket(message as IEndGamePacket);
        break;
      case EPacketTypes.MARK_TEAM:
        this.handleMarkTeamPacket(message as IMarkTeamPacket);
        break;
      case EPacketTypes.SET_BUZZER_LOCK:
        this.handleSetBuzzerLockPacket(message as ISetBuzzerLockPacket);
        break;
      case EPacketTypes.TEAM_LOCKOUTS_CHANGED: {
        const update = message as ITeamLockoutsChanged;
        const state = this.currentGameState;
        if (state && state.currentQuestionNumber === update.currentQuestionNumber && Rounds.matches(state, update.navigation)
          && (state.lockoutRevision == null || state.lockoutRevision <= update.lockoutRevision)) {
          state.lockoutRevision = update.lockoutRevision;
          state.lockedOutTeamIds = update.lockedOutTeamIds;
          state.setBuzzerLock = update.setBuzzerLock;
        }
        break;
      }
      case EPacketTypes.RESET_SERVER:
        this.handleResetServerPacket(message as IResetServerPacket);
        break;
      case EPacketTypes.UPDATE_MEDIA_STATE:
        this.handleMediaStateUpdate(message as IUpdateMediaStatePacket);
        break;
      case EPacketTypes.SET_MEDIA_VOLUME:
        this.handleMediaVolumePacket(message as ISetMediaVolumePacket);
        break;
      case EPacketTypes.GRADE_ANSWER:
        if (this.currentGameState != null) {
          GameStateHelper.applyGrade(this.currentGameState, message as IGradeAnswerPacket);
        }
        this.gradeAnswerSubject.next(message as IGradeAnswerPacket);
        break;
      case EPacketTypes.UPDATE_TEAMS:
        this.handleUpdateTeamsPacket(message as IUpdateTeamsPacket);
        break;
      case EPacketTypes.UPDATE_INFO:
        this.updateInfoSubject.next(message as IUpdateInfoPacket);
        break;
      case EPacketTypes.MASTER_ACCESS:
        if (this.initedAsMaster) {
          this.setMasterToken((message as IMasterAccessPacket).token);
        }
        break;
      case EPacketTypes.STORAGE_ACCESS:
        this.storageTokenSubject.next((message as IStorageAccessPacket).token);
        break;
      case EPacketTypes.AUTOSAVE_INFO:
        this.autosaveInfoSubject.next(message as IAutosaveInfoPacket);
        break;
      case EPacketTypes.MASTER_TAKEN_OVER:
        this.handleMasterTakenOver();
        break;
      case EPacketTypes.AVAILABLE_BUZZERS:
        this.setAvailableBuzzers((message as IAvailableBuzzersPacket).availableBuzzers);
        break;
      case EPacketTypes.USB_BUZZERS:
        this.usbBuzzersSubject.next((message as IUsbBuzzersPacket).buzzers ?? []);
        break;
      case EPacketTypes.BOX_SETTINGS:
        this.boxSettingsSubject.next(message as IBoxSettingsPacket);
        break;
      case EPacketTypes.SET_ACTIVE_EXTENSION:
        this.handleSetActiveExtensionPacket(message as ISetActiveExtensionPacket);
        break;
      case EPacketTypes.TEAM_BUZZERS_PRESSED: {
        const press = message as ITeamBuzzersPressed;
        if (this.registrationId !== null && press.registrationId === this.registrationId) {
          this.teamPresses.next(press);
        }
        break;
      }
      case EPacketTypes.PREVIEW_TEAMS:
        if (this.initedAsScreen) {
          const preview = message as IPreviewTeamsPacket;
          this.previewTeamsSubject.next(preview.teams ?? []);
          if (preview.display) {
            this.displayTheme.next(preview.display);
          }
        }
        break;
      case EPacketTypes.SET_LANGUAGE:
        // what the master chose
        if (this.initedAsScreen) {
          this.language.setLanguage((message as ISetLanguagePacket).language);
        }
        break;
      default:
        break;
    }
  }

  async ngOnDestroy(): Promise<void> {
    this.clearMasterRetry();
    if (this.webSocketListenSubscription != null && (await this.webSocketListenSubscription) != null) {
     (await this.webSocketListenSubscription).unsubscribe();
    }
  }

  private handlePresetupAvailableInfo(packet: IPresetupAvailableInfoPacket): void {
    // only accept this packet when the master was just accepted, hence no game is really started yet
    // older servers don't say, and always had them
    this.analogBuzzers = packet.analogBuzzers !== false;
    if (this.currentGameStateInAutomaton === EGameStatesMaster.MASTER_ACCEPTED) {
      this.setNewGameState(EGameStatesMaster.RECEIVED_PRESETUP_DATA);
      this.setAvailableBuzzers(packet.availableBuzzers);
      // the game of before a reset or a takeover is over; the play page shows it until it is left
      this.redirect(baseUrlMaster + pathsMaster.home).then(() => this.clearGameData());
    } else if (this.currentGameStateInAutomaton === EGameStatesMaster.RECEIVED_PRESETUP_DATA) {
      // registered again after a lost connection; a restarted server has new buzzer IDs
      this.setAvailableBuzzers(packet.availableBuzzers);
    }
  }

  private setNewGameState(newState: EGameStatesMaster): void {
    Logger.log(`Setting new game state: ${EGameStatesMaster[newState]}`);
    this.previousGameStateInAutomaton = this.currentGameStateInAutomaton;
    this.currentGameStateInAutomaton = newState;
  }

  private handleResponsePackets(packet: IResponsePacket): void {
    if (packet.responseTo === EPacketTypes.REGISTER_MASTER && this.isRegisteringAsMaster()) {
      this.handleMasterRegistrationResponse(packet);
    } else if (packet.responseTo === EPacketTypes.SETUP_GAME && this.currentGameStateInAutomaton === EGameStatesMaster.RECEIVED_PRESETUP_DATA) {
      this.handleGameSetupResponse(packet);
    } else if (packet.responseTo === EPacketTypes.START_GAME && this.currentGameStateInAutomaton === EGameStatesMaster.READY_TO_START) {
      this.handleStartGameResponse(packet);
    } else if (packet.responseTo === EPacketTypes.INSTALL_UPDATE) {
      this.installUpdateResponseSubject.next(packet);
    } else if ([EPacketTypes.SAVE_BOX_SETTINGS, EPacketTypes.RESTART_BOX, EPacketTypes.ADD_SSH_KEY, EPacketTypes.REMOVE_SSH_KEY]
      .includes(packet.responseTo)) {
      this.boxSettingsResponseSubject.next(packet);
    }
  }

  private isRegisteringAsMaster(): boolean {
    // after a lost connection, a master that is setting up registers again, see onReconnected()
    return [EGameStatesMaster.STARTING, EGameStatesMaster.MASTER_ACCEPTED, EGameStatesMaster.RECEIVED_PRESETUP_DATA]
      .includes(this.currentGameStateInAutomaton);
  }

  private handleMasterRegistrationResponse(packet: IResponsePacket): void {
    const wantsTakeOver = this.takeOverRequested;
    this.takeOverRequested = false;
    this.pendingPin = undefined;
    if (packet.wasSuccessful) {
      this.masterRejection = null;
      this.masterRetryCount = 0;
      if (this.registrationId !== null) {
        this.setTeamRegistration(true);
      }
      if (this.registrationId !== null || this.previewDisplay || this.previewTeamsSubject.value.length) {
        this.sendPreviewTeams();
      }
      if (this.currentGameStateInAutomaton === EGameStatesMaster.STARTING) {
        this.setNewGameState(EGameStatesMaster.MASTER_ACCEPTED);
      }
    } else {
      this.masterRejection = {isGameRunning: !!packet.isGameRunning, takenOver: false};
      if (packet.pinRefusal != null) {
        this.masterRejection = {...this.masterRejection, pinRefusal: packet.pinRefusal, retryAfterSeconds: packet.retryAfterSeconds, wantsTakeOver};
        // the server no longer knows the token (another device became the master, or the server restarted)
        this.setMasterToken(null);
      }
      this.setNewGameState(EGameStatesMaster.REJECTED);
      this.redirect(baseUrlMaster + pathsMaster.masterAlreadyRegistered);
    }
  }

  private handleMasterTakenOver(): void {
    if (!this.initedAsMaster) {
      return;
    }
    this.masterRejection = {isGameRunning: this.isInGame(), takenOver: true};
    // the server revoked the token, and no longer saves for this device; the game data stays until the page is left.
    // The master token stays: the server has ended it if another device took over, and then asks for the PIN.
    this.storageTokenSubject.next(null);
    this.autosaveInfoSubject.next({packetType: EPacketTypes.AUTOSAVE_INFO, storage: null});
    this.setNewGameState(EGameStatesMaster.REJECTED);
    this.redirect(baseUrlMaster + pathsMaster.masterAlreadyRegistered);
  }

  /**
   * Like the server's isGameRunning(): a game is set up and not over yet
   */
  private isInGame(): boolean {
    return [EGameStatesMaster.READY_TO_START, EGameStatesMaster.PLAYING].includes(this.currentGameStateInAutomaton);
  }

  public getGameState(): EGameStatesMaster {
    return this.currentGameStateInAutomaton;
  }

  private redirect(target: string): Promise<boolean> {
    return this.router.navigate([target]);
  }

  public getPresetupData(): IPresetupAvailableInfoPacket {
    return this.presetupData;
  }

  /**
   * Sets up a stored game, whose state the server then saves while it is played
   * @param questions with the URLs of their media
   * @param gameState undefined for a new state
   * @param themeId how the screens look, see screen-themes.ts
   * @param scoring how answers are scored, from the game's version
   */
  public setupStoredGame(teams: ITeam[], questions: IQuestion[], gameState: IGameState | undefined, storage: IGameStorageRef,
                         isNewState: boolean, themeId?: string, scoring?: Partial<IScoring>, customTheme?: IThemeSnapshot,
                   rounds?: IRound[], mediaBase?: string, oneTryPerTile = true): Promise<void> {
    return this.setupGame(teams, questions, gameState, true, storage, isNewState, themeId, scoring, customTheme, rounds, mediaBase, oneTryPerTile);
  }

  public setupGame(teams: ITeam[], questions: IQuestion[], currentGameState?: IGameState, sendPacket: boolean = true,
                   storage?: IGameStorageRef, isNewState?: boolean, themeId?: string, scoring?: Partial<IScoring>, customTheme?: IThemeSnapshot,
                   rounds?: IRound[], mediaBase?: string, oneTryPerTile = true): Promise<void> {
    // a copy, so the state the caller passed (e.g. a loaded savegame) stays as it was
    const promise: Promise<void> = this.setGameData(teams, questions, currentGameState ? {...currentGameState} : undefined, true);
    this.rounds = rounds ?? (questions.length ? [Rounds.legacy(questions)] : []);
    if (!currentGameState && this.rounds.length) {
      Rounds.init(this.currentGameState, this.rounds, 'welcome');
    }
    const setup: ISetupPacket = {
      rounds: this.rounds, mediaBase, oneTryPerTile,
      packetType: EPacketTypes.SETUP_GAME,
      teams,
      questions,
      currentGameState,
      storage,
      isNewState,
      themeId,
      customTheme,
      // the version's, else what a continued state has
      scoring: ScoringHelper.complete(scoring ?? currentGameState?.scoring)
    };
    // as the server does it: the master shows parts of the theme (e.g. the answers' letters), its grade dialog only
    // offers what the scoring allows, and it starts the game from the welcome screen
    GameStateHelper.applySetup(this.currentGameState, setup);
    if (sendPacket) {
      this.webSocketService.send<ISetupPacket>(setup);
    }
    return promise;
  }

  private handleGameSetupResponse(packet: IResponsePacket): void {
    if (packet.wasSuccessful) {
      // the screens already show the first question, so the game starts right away
      this.setNewGameState(EGameStatesMaster.READY_TO_START);
      this.startGame();
    } else {
      this.clearGameData();
      this.setupFailed.next();
    }
  }

  private clearGameData(): void {
    this.teams = [];
    this.questions = [];
    this.rounds = [];
    this.currentGameState = null;
  }

  private handleNewMasterAcceptedPacket(packet: INewMasterAccepted): void {
    if (this.currentGameStateInAutomaton === EGameStatesMaster.STARTING) {
      // the server answers a takeover of a running game with this packet instead of a response
      this.takeOverRequested = false;
      this.pendingPin = undefined;
      this.masterRejection = null;
      this.masterRetryCount = 0;
      if (packet.availableBuzzers) {
        // needed to change the teams later on
        this.setAvailableBuzzers(packet.availableBuzzers);
      }
      this.rounds = packet.rounds ?? [];
      this.setGameData(packet.teams, packet.questions, packet.currentGameState);
      // the screens still show the running game, so it goes on right away
      this.setNewGameState(EGameStatesMaster.READY_TO_START);
      this.startGame();
    }
  }

  private handleStartGameResponse(packet: IResponsePacket): void {
    if (packet.wasSuccessful) {
      this.setNewGameState(EGameStatesMaster.PLAYING);
      this.redirect(baseUrlMaster + pathsMaster.play);
    }
  }

  public startGame(): void {
    this.webSocketService.send<IStartGamePacket>({
      packetType: EPacketTypes.START_GAME
    });
  }

  public getTeams(): ITeam[] {
    return this.teams;
  }

  public getQuestions(): IQuestion[] {
    return this.questions;
  }

  public async setGameData(teams: ITeam[], questions: IQuestion[], gameState?: IGameState, dotNotMergeBuzzerIds: boolean = false): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!dotNotMergeBuzzerIds) {
        this.teams = this.mergeBuzzerIdsFromPresetupDataWithSetTeams(teams);
      } else {
        this.teams = teams;
      }
      for (const team of this.teams) {
        if (team.points == null) {
          team.points = 0;
        }
      }
      this.applyBuzzerColors(this.teams);
      this.questions = questions;
      if (gameState == null) {
        this.currentGameState = {
          currentQuestionNumber: 0,
          loggedAnswers: [],
          activatedAnswers: [],
          markedTeamIds: [],
          // if no gameState was passed, we can probably assume that the lock is not set since the game might be just starting
          setBuzzerLock: false,
          mediaQuestionState: {
            mediaState: EMediaStates.NO_MEDIA,
            questionState: EQuestionAnswerStates.SHOWN,
            answerState: EQuestionAnswerStates.WAIT_FOR_MEDIA
          },
          mediaVolume: PacketHelper.getDefaultMediaVolume()
        };
      } else {
        this.currentGameState = gameState;
      }
      resolve();
    });
  }

  public getQuestion(i: number): IQuestion {
    return this.questions[i];
  }

  public getCurrentQuestion(): IQuestion {
    if (!this.currentGameState) { return null; }
    return this.getQuestion(this.currentGameState.currentQuestionNumber);
  }

  public getCurrentQuestionNumber(): number {
    return this.currentGameState?.currentQuestionNumber ?? 0;
  }

  public addPoint(team: ITeam): void {
    this.addPoints(team, 1);
  }

  public addPoints(team: ITeam, points: number): void {
    team.points += points;
    this.sendSetTeamsSetPointsPacket(team);
  }

  public static getQuestionPoints(question: IQuestion | null | undefined): number {
    return question?.points ?? 1;
  }

  /**
   * How answers are scored in the running game
   */
  public getScoring(): IScoring {
    return this.board ? {doubleAnswer: 'none', wrongAnswer: 'questionPoints', lockAfterWrongAnswer: this.currentGameState.oneTryPerTile}
      : ScoringHelper.complete(this.currentGameState?.scoring);
  }

  /**
   * Point values are only worth showing when they differ, i.e. some question is not worth the default 1 point
   */
  public hasCustomQuestionPoints(): boolean {
    return (this.questions ?? []).some(question => GameService.getQuestionPoints(question) !== 1);
  }

  /**
   * What a question is worth, e.g. "3 Punkte"; null unless some question in the game is not worth the default 1
   */
  public getQuestionPointsLabel(question: IQuestion | null | undefined): string | null {
    if (!this.hasCustomQuestionPoints()) {
      return null;
    }
    const points = GameService.getQuestionPoints(question);
    return tn('common.points', points);
  }

  public removePoint(team: ITeam): void {
    team.points -= 1;
    this.sendSetTeamsSetPointsPacket(team);
  }

  private sendSetTeamsSetPointsPacket(team: ITeam): void {
    this.webSocketService.send<ITeamSetPointsPacket>({
      packetType: EPacketTypes.TEAM_SET_POINTS,
      points: team.points,
      teamId: team.teamId
    });
  }

  /**
   * Puts the teams of a saved state on the buzzers that are available now, since buzzer IDs are new on every server
   * start. Teams whose buzzer no longer exists are dropped, and so are their marks.
   */
  public mapTeamsToBuzzers(teams: ITeam[], gameState?: IGameState): {teams: ITeam[], gameState?: IGameState} {
    const copies = (teams ?? []).map(team => ({...team}));
    const savedTeamIds = new Map<ITeam, string>(copies.map(team => [team, team.teamId]));
    const mappedTeams = this.setCurrentBuzzerIdsToTeams(copies);
    if (!gameState) {
      return {teams: mappedTeams, gameState};
    }
    const newTeamIds = new Map<string, string>();
    mappedTeams.forEach(team => newTeamIds.set(savedTeamIds.get(team), team.teamId));
    const remap = (ids?: string[]) => Array.isArray(ids) ? ids.filter(id => newTeamIds.has(id)).map(id => newTeamIds.get(id)) : [];
    return {
      teams: mappedTeams,
      gameState: {
        ...gameState,
        markedTeamIds: remap(gameState.markedTeamIds),
        lockedOutTeamIds: remap(gameState.lockedOutTeamIds),
        gradedTeamId: newTeamIds.get(gameState.gradedTeamId)
      }
    };
  }

  public getGameName(): string {
    return ConfigService.get().gameName + ' ' + ConfigService.get().masterName;
  }

  /**
   * This one is just to mark an answer as given, without revealing if it is true
   */
  public logInAnswer(answer: IAnswer): void {
    this.sendAnswerSetStatePacket(PacketHelper.makeAnswerSetSatePacket(EAnswerStates.LOG_IN, answer));
  }

  /**
   * This one activates a given answer, revealing if it was true
   */
  public activateAnswer(answer: IAnswer): void {
    this.sendAnswerSetStatePacket(PacketHelper.makeAnswerSetSatePacket(EAnswerStates.ACTIVATE, answer));
  }

  public logOutAnswer(answer: IAnswer): void {
    this.sendAnswerSetStatePacket(PacketHelper.makeAnswerSetSatePacket(EAnswerStates.LOG_OUT, answer));
  }

  private sendAnswerSetStatePacket(packet: IAnswerSetStatePacket): void {
    // the server does not send these back to the master, so keep track of them here
    GameStateHelper.applyAnswerState(this.currentGameState, packet);
    this.webSocketService.send<IAnswerSetStatePacket>({...packet, navigation: Rounds.context(this.currentGameState)});
  }

  get board() { return boardProgress(this.currentGameState); }

  boardCommand(command: BoardCommand): void {
    this.webSocketService.send({...command, navigation: Rounds.context(this.currentGameState)});
  }

  public get activeRound(): IRound | undefined {
    return this.rounds.find(r => r.id === this.currentGameState?.currentRoundId);
  }

  public get nextRound(): IRound | undefined {
    const index = this.rounds.indexOf(this.activeRound);
    return index < 0 ? undefined : this.rounds[index + 1];
  }

  public advanceRound(): void {
    if (this.nextRound && !this.hasNextQuestion()) {
      this.webSocketService.send<ISetRound>({packetType: EPacketTypes.SET_ROUND,
        targetId: this.nextRound.id, navigation: Rounds.context(this.currentGameState)});
    }
  }

  private navigateTo(index: number): IQuestion {
    const packet = PacketHelper.makeSetQuestionPacket(index);
    packet.targetId = this.questions[index]?.id;
    packet.navigation = Rounds.context(this.currentGameState);
    this.webSocketService.send<ISetQuestionPacket>(packet);
    return this.getCurrentQuestion();
  }

  public getPreviousQuestion(): IQuestion {
    return this.hasPreviousQuestion() ? this.navigateTo(this.getCurrentQuestionNumber() - 1) : this.getCurrentQuestion();
  }

  public isWelcome(): boolean {
    return !!this.currentGameState?.welcome;
  }

  public beginGame(): IQuestion {
    return this.navigateTo(0);
  }

  public getNextQuestion(): IQuestion {
    return this.hasNextQuestion() ? this.navigateTo(this.getCurrentQuestionNumber() + 1) : this.getCurrentQuestion();
  }

  public hasPreviousQuestion(): boolean {
    const index = this.getCurrentQuestionNumber();
    return (this.board ? boardRules : classicRules).canMove(index, index - 1, this.questions?.length ?? 0);
  }

  public hasNextQuestion(): boolean {
    const index = this.getCurrentQuestionNumber();
    return (this.board ? boardRules : classicRules).canMove(index, index + 1, this.questions?.length ?? 0);
  }

  public endGame(): void {
    this.setNewGameState(EGameStatesMaster.END);
    this.webSocketService.send<IEndGamePacket>(PacketHelper.makeEndGamePacket());
  }

  /**
   * This will make a copy and does not alter the original teams' array
   */
  public getTeamsOrderedByScore(): ITeam[] {
    const clonedTeamsArray: ITeam[] = TeamHelper.cloneTeams(this.teams);
    return clonedTeamsArray.sort((a, b) => {
      let ret = 0;
      if (a.points > b.points) {
        ret = -1;
      } else if (a.points < b.points) {
        ret = 1;
      }
      return ret;
    });
  }

  private registerScreen(): void {
    this.webSocketService.send<IRegisterScreenPacket>({
      packetType: EPacketTypes.REGISTER_SCREEN,
      screenId: this.screenId
    });
  }

  private handleDataForScreenPacket(packet: IDataForScreenPacket): void {
    if (this.isUsedAsScreen()) {
      this.masterConnectedSubject.next(packet.masterConnected ?? true);
      this.displayTheme.next(packet.display ?? {themeId: packet.gameState?.themeId ?? 'studio'});
      this.rounds = packet.rounds ?? [];
      const active = this.rounds.find(r => r.id === packet.gameState?.currentRoundId);
      this.setGameData(packet.teams, active?.mode === 'classic' ? active.questions : packet.questions ?? [], packet.gameState);
      if (packet.gameState?.mediaQuestionState) {
        this.updateMediaStateSubject.next({
          packetType: EPacketTypes.UPDATE_MEDIA_STATE,
          mediaQuestionState: packet.gameState.mediaQuestionState
        });
      }
      this.mediaVolumeSubject.next(packet.gameState?.mediaVolume ?? PacketHelper.getDefaultMediaVolume());
      this.isScreenDataAvailable = true;
      this.redirect(baseUrlScreen + pathsScreen.main);
    }
  }

  /**
   * Ends the game without the end screen; the server then sends the presetup data again, which takes the master to the
   * start page. The game's state stays saved, so it can be continued, unless it is discarded.
   */
  public resetServer(discardState = false): void {
    this.setNewGameState(EGameStatesMaster.MASTER_ACCEPTED);
    // the game data stays until the presetup data takes the master to the start page, since the play page is shown until then
    this.webSocketService.send<IResetServerPacket>({
      packetType: EPacketTypes.RESET_SERVER,
      discardState: discardState || undefined
    });
  }

  private isUsedAsScreen(): boolean {
    return this.initedAsScreen && !this.initedAsMaster;
  }

  /**
   * Screens get every change of points; the master only those the server makes itself, when grading an answer
   */
  private handleTeamSetPointsPacket(packet: ITeamSetPointsPacket): void {
    const team: ITeam = this.findTeam(packet.teamId);
    if (team != null) {
      team.points = packet.points;
    }
  }

  public findTeam(teamId: string): ITeam {
    for (const team of this.teams) {
      if (teamId === team.teamId) {
        return team;
      }
    }
  }

  /**
   * Screens get every change of the answers; the master only the correct answers that grading reveals
   */
  private handleAnswerSetStatePacket(packet: IAnswerSetStatePacket): void {
    GameStateHelper.applyAnswerState(this.currentGameState, packet);
    this.answerSetStatePacketSubject.next(packet);
  }

  /**
   * The buzzers of the BuzzerBox, which teams can be put on
   */
  public getAvailableBuzzers(): IBuzzer[] {
    return this.presetupData?.availableBuzzers ?? [];
  }

  /**
   * Whether the box has analog buzzers; one without them (ANALOG_BUZZERS=no in its buzzerbox.txt) only has the wireless
   * ones, and the master doesn't offer the others
   */
  public hasAnalogBuzzers(): boolean {
    return this.analogBuzzers;
  }

  /**
   * The available buzzers whenever they change. New ones are appended, so the others keep their index; the IDs of the
   * buzzers of the box change when the server restarts.
   */
  public observeAvailableBuzzers(): Observable<IBuzzer[]> {
    return this.availableBuzzersSubject.asObservable();
  }

  private setAvailableBuzzers(availableBuzzers: IBuzzer[]): void {
    this.presetupData = {packetType: EPacketTypes.PRESETUP_AVAILABLE_INFO, availableBuzzers: availableBuzzers ?? []};
    this.availableBuzzersSubject.next(this.presetupData.availableBuzzers);
  }

  /**
   * Replaces the teams of the running game, see IUpdateTeamsPacket; the server sends back the teams it took
   */
  public updateTeams(teams: ITeam[]): void {
    this.webSocketService.send<IUpdateTeamsPacket>({packetType: EPacketTypes.UPDATE_TEAMS, teams});
  }

  private handleUpdateTeamsPacket(packet: IUpdateTeamsPacket): void {
    this.teams = packet.teams;
    for (const team of this.teams) {
      team.points ??= 0;
    }
    if (this.currentGameState?.markedTeamIds) {
      this.currentGameState.markedTeamIds = this.currentGameState.markedTeamIds.filter(id => this.findTeam(id) != null);
    }
  }

  /**
   * Grades the answer of the team that buzzed; the server awards the points, see IGradeAnswerPacket
   */
  public gradeAnswer(teamId: string, result: EGradeResults, revealCorrectAnswers: boolean, answer?: IAnswer): void {
    this.webSocketService.send<IGradeAnswerPacket>({...PacketHelper.makeGradeAnswerPacket(teamId, result, revealCorrectAnswers, answer), attempt: this.board?.attempt, navigation: Rounds.context(this.currentGameState)});
  }

  /**
   * Opens the grade dialog again after the master closed it without grading, see QuestionPaneComponent
   */
  public requestGrading(): void {
    this.gradingRequestSubject.next();
  }

  public observeGradingRequests(): Observable<void> {
    return this.gradingRequestSubject.asObservable();
  }

  public observeGradeAnswerPackets(): Observable<IGradeAnswerPacket> {
    return this.gradeAnswerSubject.asObservable();
  }

  private handleSetQuestionPacket(packet: ISetQuestionPacket | ISetRound): void {
    const state = packet.state;
    const round = this.rounds.find(r => r.id === state?.currentRoundId);
    if (!state || !round || state.navigationRevision <= this.currentGameState.navigationRevision) { return; }
    if (round.mode === 'classic' && 'screenQuestion' in packet && packet.screenQuestion) {
      round.questions[state.currentQuestionNumber] = packet.screenQuestion;
    }
    this.currentGameState = state;
    this.questions = round.mode === 'classic' ? round.questions : [];
    this.handleMarkTeamPacket(PacketHelper.makeUnmarkAllTeamsPacket());
    this.cbUpdateCurrentQuestion?.();
  }

  public observeAnswerSetStatePacket(): Observable<IAnswerSetStatePacket> {
    return this.answerSetStatePacketSubject.asObservable();
  }

  public setCallbackUpdateCurrentQuestion(cb: ZeroVoidCallback): void {
    this.cbUpdateCurrentQuestion = cb;
  }

  private handleEndGamePacket(packet: IEndGamePacket): void {
    this.masterConnectedSubject.next(true);
    if (this.isUsedAsScreen() && this.cbEndGame != null) {
      this.cbEndGame();
    }
  }

  public setCallbackEndGame(cb: ZeroVoidCallback): void {
    this.cbEndGame = cb;
  }

  public sendKeypress(keyCode: string): void {
    this.webSocketService.send<IKeypressOnScreenPacket>(PacketHelper.makeKeypressOnScreenPacket(keyCode));
  }

  /**
   * Gives each team the color of its buzzer, as the server does with its own copy of the teams (which it only sends
   * the master again when a buzzer's color changes). Without it, the master's teams would take the palette's color by
   * their position, while the screens show the buzzers' colors.
   */
  private applyBuzzerColors(teams: ITeam[]): void {
    const buzzers = this.getAvailableBuzzers();
    for (const team of teams) {
      const color = buzzers.find(buzzer => buzzer.id === team.buzzerId)?.color;
      if (color == null) {
        delete team.color;
      } else {
        team.color = color;
      }
    }
  }

  private mergeBuzzerIdsFromPresetupDataWithSetTeams(teams: ITeam[]): ITeam[] {
    if (this.presetupData != null) {
    const availableBuzzers = this.presetupData.availableBuzzers;
    for (let i = 0; i < teams.length; i++) {
      // teams without a buzzerIndex sit on the buzzers in order
      const buzzer = availableBuzzers[teams[i].buzzerIndex ?? i];
      if (buzzer != null) {
        teams[i].buzzerId = buzzer.id;
        teams[i].teamId = buzzer.id;
      }
      }
    }
    return teams;
  }

  private handleMarkTeamPacket(packet: IMarkTeamPacket): void {
    if (this.currentGameState != null) {
      GameStateHelper.applyMarkTeam(this.currentGameState, packet);
    }
    this.markTeamSubject.next(packet);
  }

  public observeMarkTeamPackets(): Observable<IMarkTeamPacket> {
    return this.markTeamSubject.asObservable();
  }

  public setMarkTeam(teamId: string, marked: boolean = true): void {
    this.webSocketService.send<IMarkTeamPacket>({...PacketHelper.makeMarkTeamPacket(teamId, marked), navigation: Rounds.context(this.currentGameState)});
  }

  public sendUnmarkAllTeamsPacket(): void {
    this.webSocketService.send<IMarkTeamPacket>({
      navigation: Rounds.context(this.currentGameState),
      packetType: EPacketTypes.MARK_TEAM,
      teamId: null,
      mark: null,
      unmarkAll: true
    });
  }

  public observeBuzzerLockPackets(): Observable<ISetBuzzerLockPacket> {
    if (this.setBuzzerLockSubject == null) {
      this.setBuzzerLockSubject = new Subject<ISetBuzzerLockPacket>();
    }
    return this.setBuzzerLockSubject.asObservable();
  }

  private handleSetBuzzerLockPacket(packet: ISetBuzzerLockPacket): void {
    if (this.currentGameState != null) {
      this.currentGameState.setBuzzerLock = packet.setLock;
    }
    if (this.setBuzzerLockSubject != null) {
      this.setBuzzerLockSubject.next(packet);
    }
  }

  public setBuzzerLock(setState: boolean): void {
    this.currentGameState.setBuzzerLock = setState;
    const buzzerLockPacket = PacketHelper.makeBuzzerLockPacket(setState);
    this.webSocketService.send<ISetBuzzerLockPacket>({...buzzerLockPacket, navigation: Rounds.context(this.currentGameState)});
  }

  public observeIsWebsocketConnected(): Observable<boolean> {
    return this.webSocketService.observeConnected();
  }

  public observeMasterConnected(): Observable<boolean> {
    return this.masterConnectedSubject.asObservable();
  }

  /**
   * Puts the teams of a savegame on the buzzers that are available now. Teams whose buzzer no longer exists are dropped.
   * A UDP buzzer keeps its ID but not its index, which depends on the order the buzzers were found in; the buzzers of
   * the box are found by index.
   */
  private setCurrentBuzzerIdsToTeams(teams: ITeam[]): ITeam[] {
    const availableBuzzers = this.presetupData.availableBuzzers;
    const ret: ITeam[] = [];
    for (let i = 0; i < teams.length; i++) {
      const team = teams[i];
      // savegames from before buzzerIndex existed have their teams on the buzzers in order
      const buzzerIndex = BuzzerHelper.isUdpBuzzerId(team.buzzerId)
        ? availableBuzzers.findIndex(buzzer => buzzer.id === team.buzzerId)
        : team.buzzerIndex ?? i;
      const buzzer = availableBuzzers[buzzerIndex];
      // nor does a team of the box end up on a UDP buzzer, e.g. from a config that had more buzzers
      if (buzzer == null || BuzzerHelper.isUdpBuzzerId(buzzer.id) !== BuzzerHelper.isUdpBuzzerId(team.buzzerId)) {
        continue;
      }
      team.buzzerIndex = buzzerIndex;
      team.teamId = availableBuzzers[buzzerIndex].id;
      team.buzzerId = availableBuzzers[buzzerIndex].id;
      ret.push(team);
    }
    return ret;
  }

  private handleResetServerPacket(packet: IResetServerPacket): void {
    this.masterConnectedSubject.next(true);
    window.location.reload();
  }

  public releaseBuzzerLock(): void {
    this.webSocketService.send<ISetBuzzerLockPacket>({...PacketHelper.makeBuzzerLockPacket(false), navigation: Rounds.context(this.currentGameState)});
  }

  public unlockTeams(teamId: string | null): void {
    this.webSocketService.send<IUnlockTeams>({
      packetType: EPacketTypes.UNLOCK_TEAMS, teamId,
      ...(this.currentGameState.currentRoundId ? {navigation: Rounds.context(this.currentGameState)} : {}),
      lockoutRevision: this.currentGameState.lockoutRevision
    });
  }

  /**
   * The installed version and the update bundles on the USB sticks, which the server sends to the master
   */
  public observeUpdateInfo(): Observable<IUpdateInfoPacket> {
    return this.updateInfoSubject.asObservable();
  }

  public observeInstallUpdateResponses(): Observable<IResponsePacket> {
    return this.installUpdateResponseSubject.asObservable();
  }

  /**
   * @param allowUnsigned install the bundle even without a valid signature, after the user was warned
   */
  public installUpdate(fileName: string, allowUnsigned = false): void {
    this.webSocketService.send<IInstallUpdatePacket>({packetType: EPacketTypes.INSTALL_UPDATE, fileName, allowUnsigned});
  }

  /**
   * The wireless buzzers plugged into the box over USB, which can be adopted (given the box's WiFi)
   */
  public observeUsbBuzzers(): Observable<IUsbBuzzer[]> {
    return this.usbBuzzersSubject.asObservable();
  }

  /**
   * Gives the buzzer the box's WiFi; observeUsbBuzzers() tells how it goes
   */
  /**
   * @param color the color of the buzzer's case ("#rrggbb", "" for none), which it keeps; undefined keeps the one it has
   */
  public adoptUsbBuzzer(path: string, color?: string): void {
    this.webSocketService.send<IAdoptUsbBuzzerPacket>({packetType: EPacketTypes.ADOPT_USB_BUZZER, path, color});
  }

  /**
   * The box's settings, after requestBoxSettings() and after saving them
   */
  public observeBoxSettings(): Observable<IBoxSettingsPacket> {
    return this.boxSettingsSubject.asObservable();
  }

  /**
   * The answers to saveBoxSettings(), restartBox(), addSshKey() and removeSshKey()
   */
  public observeBoxSettingsResponses(): Observable<IResponsePacket> {
    return this.boxSettingsResponseSubject.asObservable();
  }

  public requestBoxSettings(): void {
    this.webSocketService.send<IGamePacket>({packetType: EPacketTypes.REQUEST_BOX_SETTINGS});
  }

  /**
   * @param values only the settings that change, by key; they count from the box's next start
   */
  public saveBoxSettings(values: Record<string, string>): void {
    this.webSocketService.send<ISaveBoxSettingsPacket>({packetType: EPacketTypes.SAVE_BOX_SETTINGS, values});
  }

  public restartBox(): void {
    this.webSocketService.send<IGamePacket>({packetType: EPacketTypes.RESTART_BOX});
  }

  /**
   * Lets the public key log into the box over SSH, right away
   */
  public addSshKey(key: string): void {
    this.webSocketService.send<IAddSshKeyPacket>({packetType: EPacketTypes.ADD_SSH_KEY, key});
  }

  public removeSshKey(fingerprint: string): void {
    this.webSocketService.send<IRemoveSshKeyPacket>({packetType: EPacketTypes.REMOVE_SSH_KEY, fingerprint});
  }

  /**
   * How saving the running game goes, which the server reports
   */
  public observeAutosaveInfo(): Observable<IAutosaveInfoPacket> {
    return this.autosaveInfoSubject.asObservable();
  }

  /**
   * The token for the storage API, or null until the server accepted this device as the master
   */
  public getStorageToken(): string | null {
    return this.storageTokenSubject.getValue();
  }

  public getGameStateData(): IGameState {
    return this.currentGameState;
  }
  public observeMediaStateUpdates(): Observable<IUpdateMediaStatePacket> {
    return this.updateMediaStateSubject.asObservable();
  }

  /**
   * Changes the given parts of the current media question state and sends it to the server; the rest stays as it is.
   */
  public changeMediaState(changes: Partial<IMediaQuestionState>): void {
    const current = this.getCurrentMediaQuestionState();
    const mediaQuestionState: IMediaQuestionState = {...current, ...changes};
    // RESET restarts the media once; it must not be sent again with unrelated changes
    if (changes.mediaState === undefined && current.mediaState === EMediaStates.RESET) {
      mediaQuestionState.mediaState = EMediaStates.PLAYING;
    }
    this.currentGameState.mediaQuestionState = mediaQuestionState;
    const mediaPacket = PacketHelper.makeMediaStatePacketFromQuestionState(mediaQuestionState);
    this.webSocketService.send<IUpdateMediaStatePacket>({...mediaPacket, navigation: Rounds.context(this.currentGameState)});
  }

  /**
   * Marks the media as played to the end: a question and answers waiting for the media are shown.
   */
  public finishMedia(changes: Partial<IMediaQuestionState> = {}): void {
    const current = this.getCurrentMediaQuestionState();
    const reveal = (state: EQuestionAnswerStates) => state === EQuestionAnswerStates.WAIT_FOR_MEDIA ? EQuestionAnswerStates.SHOWN : state;
    this.changeMediaState({
      mediaState: EMediaStates.FINISHED,
      questionState: reveal(current.questionState),
      answerState: reveal(current.answerState),
      ...changes
    });
  }

  public observeMediaVolume(): Observable<IMediaVolume> {
    return this.mediaVolumeSubject.asObservable();
  }

  public getCurrentMediaVolume(): IMediaVolume {
    return this.currentGameState?.mediaVolume ?? PacketHelper.getDefaultMediaVolume();
  }

  public setMediaVolume(mediaVolume: IMediaVolume): void {
    this.currentGameState.mediaVolume = mediaVolume;
    this.webSocketService.send<ISetMediaVolumePacket>(PacketHelper.makeMediaVolumePacket(mediaVolume));
  }

  private handleMediaVolumePacket(packet: ISetMediaVolumePacket): void {
    if (this.currentGameState != null) {
      this.currentGameState.mediaVolume = packet.mediaVolume;
    }
    this.mediaVolumeSubject.next(packet.mediaVolume);
  }

  public getCurrentMediaQuestionState(): IMediaQuestionState {
    return this.currentGameState?.mediaQuestionState ?? PacketHelper.getDefaultMediaState();
  }

  private handleMediaStateUpdate(packet: IUpdateMediaStatePacket): void {
    this.currentGameState.mediaQuestionState = packet.mediaQuestionState;
    this.updateMediaStateSubject.next(packet);
  }
}
