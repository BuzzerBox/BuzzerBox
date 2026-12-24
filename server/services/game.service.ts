import {IRound, ISetRound, Rounds, classicRules, IBoardProgress, IBoardUpdate, IJeopardyRound, BoardCommand,
    boardProgress, drawnQuestion, boardRules, tilePage, pageCount, CURRENT_GAME_FORMAT_VERSION} from '../../shared/shared';
import {isEqual} from 'lodash';
import {IDisplayTheme, THEME_MEDIA_FOLDER, isSnapshot} from '../../shared/interfaces/IScreenDesign';
import {StorageApiHelper} from '../../shared/helper/storage-api.helper';
import {WebSocketConnection} from "../objects/web-socket-connection";
import {WebSocketService} from "./web-socket.service";
import {Observable, Subscription} from "rxjs";
import {
    EAnswerStates,
    EGameStates,
    EGradeResults,
    GameStateHelper,
    ModesHelper,
    EMediaStates,
    MediaHelper,
    EPacketTypes,
    EQuestionAnswerStates,
    IAnswer,
    IAnswerSetStatePacket,
    IBuzzer,
    IDataForScreenPacket,
    IEndGamePacket,
    IGamePacket,
    IGameState,
    IGradeAnswerPacket,
    IInstallUpdatePacket,
    IKeypressOnScreenPacket,
    IMarkTeamPacket,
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
    IMasterTakenOverPacket,
    IMasterAccessPacket,
    IMasterConnectionStatusPacket,
    IAutosaveInfoPacket,
    IAvailableBuzzersPacket,
    IUsbBuzzersPacket,
    IAdoptUsbBuzzerPacket,
    IBoxSettingsPacket,
    ISaveBoxSettingsPacket,
    IAddSshKeyPacket,
    IRemoveSshKeyPacket,
    ISetLanguagePacket,
    ISetActiveExtensionPacket,
    IPreviewTeam,
    ISetTeamRegistration, ITeamBuzzersPressed,
    ITeamLockoutsChanged, IUnlockTeams,
    IPreviewTeamsPacket,
    ITeam,
    ITeamSetPointsPacket,
    IUpdateInfoPacket,
    IUpdateMediaStatePacket,
    IUpdateTeamsPacket,
    BuzzerHelper,
    LanguageHelper,
    TLanguage,
    PacketHelper,
    ScoringHelper,
    PacketTypeHelper
} from "../../shared/shared";
import * as Uuid from 'uuid';
import {LoggerService} from './logger.service';
import {IUdpBuzzerState, UdpBuzzerService} from './udp-buzzer.service';
import {BuzzerProvisioningService} from './buzzer-provisioning.service';
import {BoxSettingsService} from './box-settings.service';
import {ConfigService} from './config.service';
import {ObjectHelper} from '../../shared/helper/object.helper';
import {UpdateService} from './update.service';
import {StorageService} from './storage.service';
import {AutosaveService} from './autosave.service';
import {ClockService} from './clock.service';
import {MasterAccessService} from './master-access.service';
import {ScreenModeService} from './screen-mode.service';
import {IExtensionHost, IServerExtension, TExtensionPacketHandler} from '../extensions/server-extension';

export class GameService {
    private static instance: GameService;
    // bounds for what a master sends in IPreviewTeamsPacket
    private static readonly MAX_PREVIEW_TEAMS = 64;
    private static readonly MAX_PREVIEW_NAME_LENGTH = 100;
    private webSocketConnectionMaster: WebSocketConnection;
    // the device of the current or last master, see mayBecomeMaster()
    private lastMasterId: string | undefined;
    private webSocketConnectionsScreens: Map<string, WebSocketConnection>;
    private newConnectionEstablished$: Observable<WebSocketConnection>;
    private newConnectionEstablishedSubscription: Subscription;
    private newMessageMasterSubscription: Subscription;
    private currentStateInAutomaton: EGameStates;
    private previousStateInAutomaton: EGameStates;
    // the buzzers of the box, from the config, see getBoxBuzzers()
    private boxBuzzers: IBuzzer[];
    // whether an extension presses them, see IExtensionHost.enableBoxBuzzers()
    private areBoxBuzzersEnabledByExtension = false;
    private readonly lockReleasedCallbacks: ((origin: string | undefined) => void)[] = [];
    private readonly extensionPacketHandlers = new Map<number, {handler: TExtensionPacketHandler, isFromScreens: boolean}>();
    private teams: ITeam[] = [];
    private questions: IQuestion[] = [];
    private rounds: IRound[] = [];
    private checkingSetup = false;
    private continued = false;
    private currentGameState: IGameState;
    private keypressLocked = false;
    // whether the master that rejoined left a game that was already running, so starting it again continues it
    private resumesRunningGame = false;
    // whether the game was ended, for its saved state
    private gameFinished = false;
    private lockoutRevision = 0;
    private readonly lockoutCallbacks: ((buzzerIds: string[]) => void)[] = [];
    private configInvalidReason: string;
    // what the master chose, which the screens follow; unknown until a master registered, and kept across games
    private language: TLanguage | undefined;
    // The setup state also covers the menu. Only a preparing master opens registration.
    private registrationId: number | null = null;
    // the teams the master is entering before a game, which the screens show while they wait, see IPreviewTeamsPacket
    private previewTeams: IPreviewTeam[] = [];
    // The last game survives a return to the lobby, but never a server restart.
    private lastDisplay: IDisplayTheme = {themeId: 'studio'};
    private previewDisplay?: IDisplayTheme;
    // the extensions that started, see startExtensions()
    private readonly startedExtensionIds = new Set<string>();
    // the extensions that started, by ID, for the TV's resolution of their mode (applyScreenMode)
    private readonly startedExtensions = new Map<string, IServerExtension>();
    // the extension whose mode is on, which the master and the screens follow, or null for the quiz
    private activeExtensionId: string | null = null;
    // the modes startServer() resolved from MODES of buzzerbox.txt, which isModeEnabled() tells the extensions while they
    // start; undefined: all
    private enabledModes: string[] | undefined;
    // the modes the box runs (ModesHelper.QUIZ for the quiz, IDs of started extensions with a mode), in their order
    private modes: string[] = [ModesHelper.QUIZ];

    private constructor() {
        if (!this.validateConfig()) {
            throw new Error(this.configInvalidReason);
        }
        this.webSocketConnectionsScreens = new Map<string, WebSocketConnection>();
        this.currentGameState = this.makeInitialGameState();
        this.newConnectionEstablished$ = WebSocketService.get().start();
        this.newConnectionEstablishedSubscription = this.newConnectionEstablished$.subscribe(this.onNewConnection.bind(this))
        // When this is instantiated, the game is looking for a master
        this.setNewState(EGameStates.WAITING_FOR_MASTER);
        // their IDs stay the same while the server runs
        this.getBoxBuzzers();
        UdpBuzzerService.get().setStateProvider(this.getUdpBuzzerState.bind(this));
        UdpBuzzerService.get().addOnPressCallback(this.pressBuzzers.bind(this));
        UdpBuzzerService.get().addOnBuzzersChangedCallback(() => {
            // a buzzer that got another color shows its team in it
            if (this.applyBuzzerColors(this.teams)) {
                const updateTeamsPacket: IUpdateTeamsPacket = {packetType: EPacketTypes.UPDATE_TEAMS, teams: this.teams};
                this.sendToMaster<IUpdateTeamsPacket>(updateTeamsPacket);
                this.sendToAllScreens<IUpdateTeamsPacket>(updateTeamsPacket);
                if (this.isGameSetUp()) {
                    AutosaveService.get().changed();
                }
            }
            this.sendToMaster<IAvailableBuzzersPacket>({
                packetType: EPacketTypes.AVAILABLE_BUZZERS,
                availableBuzzers: this.getAvailableBuzzers()
            });
            // a buzzer plugged in over USB shows whether it is connected
            this.sendToMaster<IUsbBuzzersPacket>({
                packetType: EPacketTypes.USB_BUZZERS,
                buzzers: BuzzerProvisioningService.get().getBuzzers()
            });
        });
        BuzzerProvisioningService.get().addOnChangedCallback(buzzers => this.sendToMaster<IUsbBuzzersPacket>({
            packetType: EPacketTypes.USB_BUZZERS,
            buzzers
        }));
        UpdateService.get().observeInfo().subscribe(info => this.sendToMaster<IUpdateInfoPacket>(info));
        AutosaveService.get().observeInfo().subscribe(info => this.sendToMaster<IAutosaveInfoPacket>(info));
    }

    public static get(): GameService {
        if (this.instance == null) {
            this.instance = new GameService()
        }
        return this.instance;
    }

    public static startGame(): void {
        // starts the game by instantiating is
        this.get();
    }

    /**
     * Starts the extensions, see IServerExtension. One that fails to start is left out; the game runs without it.
     */
    /**
     * Starts the extensions, see IServerExtension. One that fails to start is left out; the game runs without it. The
     * box runs the given modes (startServer() resolved them from MODES of buzzerbox.txt, see ModesHelper) and starts in
     * the first; one of an extension that didn't start is left out, and the box runs the quiz if none is left. Without
     * modes given (e.g. in specs of the past), every mode of the started extensions, the quiz first.
     */
    public startExtensions(extensions: IServerExtension[], modes?: string[]): void {
        this.enabledModes = modes;
        const modeIds: string[] = [];
        for (const extension of extensions) {
            try {
                extension.start(this.makeExtensionHost());
                this.startedExtensionIds.add(extension.id);
                this.startedExtensions.set(extension.id, extension);
                if (extension.hasMode) {
                    modeIds.push(extension.id);
                }
                LoggerService.log(`Started the extension ${extension.id}`);
            } catch (e) {
                LoggerService.error(`Could not start the extension ${extension.id}`, e);
            }
        }
        this.modes = ModesHelper.resolve(modes, modeIds);
        const missing = (modes ?? []).filter(mode => !this.modes.includes(mode));
        if (missing.length > 0) {
            LoggerService.error(`The modes ${missing.join(', ')} are left out, since their extensions didn't start`);
        }
        if (this.modes[0] !== ModesHelper.QUIZ) {
            this.activeExtensionId = this.modes[0];
        }
        LoggerService.log(`The box runs ${this.modes.join(', ')} and starts in ${this.modes[0]}`);
        this.applyScreenMode();
    }

    /**
     * Asks the kiosk for the TV's resolution of the mode that is on (IServerExtension.screenMode), or for SCREEN_MODE
     */
    private applyScreenMode(): void {
        const extension = this.activeExtensionId == null ? undefined : this.startedExtensions.get(this.activeExtensionId);
        let mode: string | undefined;
        try {
            mode = extension?.screenMode?.();
        } catch (e) {
            LoggerService.error(`Could not get the screen mode of ${extension?.id}`, e);
        }
        ScreenModeService.get().apply(mode);
    }

    private isModeEnabled(mode: string): boolean {
        return this.enabledModes == null || this.enabledModes.includes(mode);
    }

    private makeActiveExtensionPacket(): ISetActiveExtensionPacket {
        return {packetType: EPacketTypes.SET_ACTIVE_EXTENSION, extensionId: this.activeExtensionId, modes: this.modes};
    }

    private makeExtensionHost(): IExtensionHost {
        return {
            getBoxBuzzers: () => this.getBoxBuzzers(),
            enableBoxBuzzers: () => {
                this.areBoxBuzzersEnabledByExtension = true;
            },
            pressBuzzer: buzzerId => this.pressBuzzers([buzzerId]),
            onBuzzerLockoutsChanged: callback => this.lockoutCallbacks.push(callback),
            releaseFromBox: extensionId => this.releaseFromBox(extensionId),
            onLockReleased: callback => {
                this.lockReleasedCallbacks.push(callback);
            },
            getBoxSetting: key => BoxSettingsService.get().getAppliedSetting(key),
            registerPacketHandler: (packetType, handler, options) => {
                if (!PacketTypeHelper.isExtensionPacketType(packetType)) {
                    throw new Error(`Packet type ${packetType} is the core's; an extension's start at ${PacketTypeHelper.FIRST_EXTENSION_PACKET_TYPE}`);
                }
                if (this.extensionPacketHandlers.has(packetType)) {
                    throw new Error(`Packet type ${packetType} has a handler already`);
                }
                this.extensionPacketHandlers.set(packetType, {handler, isFromScreens: !!options?.isFromScreens});
            },
            sendToMaster: packet => this.sendToMaster(packet),
            sendToAllScreens: packet => this.sendToAllScreens(packet),
            isGameRunning: () => this.isGameRunning(),
            getActiveExtension: () => this.activeExtensionId,
            isModeEnabled: mode => this.isModeEnabled(mode),
            isMasterToken: token => MasterAccessService.get().isMasterToken(token)
        };
    }

    private onNewConnection(con: WebSocketConnection) {
        console.dir("new connection");

        // wait until the first packet to determine whether it is a master or a screen
        const sub = con.onMessage().subscribe((packet: IGamePacket) => {
            // a broken packet must not take the server and the running game down
            try {
                this.onPacket(con, sub, packet);
                // most packets change the game; the autosave only writes once things calm down
                if (this.isGameSetUp()) {
                    AutosaveService.get().changed();
                }
            } catch (e) {
                LoggerService.error(`Could not handle packet ${JSON.stringify(packet)}`, e);
            }
        })
    }

    private onPacket(con: WebSocketConnection, sub: Subscription, packet: IGamePacket): void {
        if (PacketTypeHelper.isExtensionPacketType(packet.packetType)) {
            this.onExtensionPacket(con, packet);
            return;
        }
        // the "sub" will be unsubscribed in the onRegisterMasterPacket
        const p = boardProgress(this.currentGameState);
        if (packet.packetType >= EPacketTypes.SET_PICKING_TEAM && packet.packetType <= EPacketTypes.RETURN_TO_BOARD) {
            if (p && con === this.webSocketConnectionMaster && this.currentStateInAutomaton === EGameStates.PLAYING
                && this.currentGameState.phase === 'question' && Rounds.matches(this.currentGameState, packet.navigation)) {
                this.onBoardCommand(packet as BoardCommand, p);
            }
            return;
        }
        // Classic answer selection, manual marking and lock toggling must not bypass the board phases.
        if (p && (packet.packetType === EPacketTypes.ANSWER_SET_STATE || packet.packetType === EPacketTypes.MARK_TEAM
            || (packet.packetType === EPacketTypes.UPDATE_MEDIA_STATE && !p.activeTileId))) { return; }
        const navigating = packet.packetType === EPacketTypes.SET_QUESTION || packet.packetType === EPacketTypes.SET_ROUND;
        const questionAction = [EPacketTypes.GRADE_ANSWER, EPacketTypes.ANSWER_SET_STATE, EPacketTypes.MARK_TEAM,
            EPacketTypes.UPDATE_MEDIA_STATE, EPacketTypes.SET_BUZZER_LOCK, EPacketTypes.UNLOCK_TEAMS].includes(packet.packetType);
        if (this.currentGameState?.currentRoundId && (navigating || questionAction)) {
            if (this.currentStateInAutomaton !== EGameStates.PLAYING
                || !Rounds.matches(this.currentGameState, packet.navigation)
                || (questionAction && this.currentGameState.phase !== 'question')) { return; }
        }
        if (packet.packetType === EPacketTypes.REGISTER_MASTER) {
            this.onRegisterMasterPacket(con, sub, packet as IRegisterMasterPacket);
        } else if (packet.packetType === EPacketTypes.REGISTER_SCREEN) {
            this.onRegisterScreenPacket(con, sub, packet as IRegisterScreenPacket);
        } else  if (packet.packetType === EPacketTypes.KEYPRESS_ON_SCREEN) {
            this.onKeypressOnScreenPacket(packet as IKeypressOnScreenPacket);
        } else if (packet.packetType === EPacketTypes.UPDATE_MEDIA_STATE) {
            // screens send this as well, when the media they play has ended
            this.onUpdateMediaStatePacket(packet as IUpdateMediaStatePacket);
        } else if (con !== this.webSocketConnectionMaster) {
            LoggerService.warn(`Ignoring packet ${EPacketTypes[packet.packetType]} since only the master may send it`);
        } else if (packet.packetType === EPacketTypes.UNLOCK_TEAMS) {
            this.onUnlockTeams(packet as IUnlockTeams);
        } else if (packet.packetType === EPacketTypes.SET_TEAM_REGISTRATION) {
            const {open, registrationId} = packet as ISetTeamRegistration;
            if (this.currentStateInAutomaton === EGameStates.WAITING_FOR_SETUP && this.activeExtensionId === null
                && Number.isSafeInteger(registrationId) && typeof open === 'boolean' && (open || registrationId === this.registrationId)) {
                this.setRegistration(open ? registrationId : null);
            }
        } else if (packet.packetType === EPacketTypes.SETUP_GAME) {
            void this.checkSetup(con, packet as ISetupPacket);
        } else if (packet.packetType === EPacketTypes.START_GAME) {
            this.onStartGamePacket(packet as IStartGamePacket);
        } else if (packet.packetType === EPacketTypes.TEAM_SET_POINTS) {
            this.onTeamSetPointsPacket(packet as ITeamSetPointsPacket);
        } else if (packet.packetType === EPacketTypes.ANSWER_SET_STATE) {
            this.onAnswerSetStatePacket(packet as IAnswerSetStatePacket);
        } else if (packet.packetType === EPacketTypes.SET_ROUND) {
            this.onSetRound(packet as ISetRound);
        } else if (packet.packetType === EPacketTypes.SET_QUESTION) {
            this.onSetQuestionPacket(packet as ISetQuestionPacket);
        } else if (packet.packetType === EPacketTypes.END_GAME) {
            this.onEndGamePacket(packet as IEndGamePacket);
        } else if (packet.packetType === EPacketTypes.RESET_SERVER) {
            this.onResetServerPacket(packet as IResetServerPacket);
        } else if (packet.packetType === EPacketTypes.MARK_TEAM) {
            this.onMarkTeamPacket(packet as IMarkTeamPacket);
        } else if (packet.packetType === EPacketTypes.SET_BUZZER_LOCK) {
            if (p) {
                if (p.stage === 'buzzed' && !(packet as ISetBuzzerLockPacket).setLock) { this.releaseFromBox(); }
                return;
            }
            // releasing from the master is like the soft release on the box: the team that buzzed is no longer marked
            if (!(packet as ISetBuzzerLockPacket).setLock) {
                this.unmarkAllTeams();
            }
            this.onSetBuzzerLockPacket(con, packet as ISetBuzzerLockPacket);
        } else if (packet.packetType === EPacketTypes.SET_MEDIA_VOLUME) {
            this.onSetMediaVolumePacket(packet as ISetMediaVolumePacket);
        } else if (packet.packetType === EPacketTypes.GRADE_ANSWER) {
            this.onGradeAnswerPacket(packet as IGradeAnswerPacket);
        } else if (packet.packetType === EPacketTypes.UPDATE_TEAMS) {
            this.onUpdateTeamsPacket(packet as IUpdateTeamsPacket);
        } else if (packet.packetType === EPacketTypes.INSTALL_UPDATE) {
            this.onInstallUpdatePacket(packet as IInstallUpdatePacket);
        } else if (packet.packetType === EPacketTypes.ADOPT_USB_BUZZER) {
            const adoptPacket = packet as IAdoptUsbBuzzerPacket;
            BuzzerProvisioningService.get().adopt(adoptPacket.path, adoptPacket.color);
        } else if (packet.packetType === EPacketTypes.REQUEST_BOX_SETTINGS) {
            this.sendBoxSettings().catch(e => LoggerService.error('Could not send the box\'s settings', e));
        } else if (packet.packetType === EPacketTypes.SAVE_BOX_SETTINGS) {
            this.answerFailure(packet, this.onSaveBoxSettingsPacket(packet as ISaveBoxSettingsPacket));
        } else if (packet.packetType === EPacketTypes.RESTART_BOX) {
            this.answerFailure(packet, this.onRestartBoxPacket(packet));
        } else if (packet.packetType === EPacketTypes.ADD_SSH_KEY) {
            this.answerFailure(packet, this.onChangeSshKeysPacket(packet, BoxSettingsService.get().addSshKey((packet as IAddSshKeyPacket).key)));
        } else if (packet.packetType === EPacketTypes.REMOVE_SSH_KEY) {
            this.answerFailure(packet, this.onChangeSshKeysPacket(packet,
                BoxSettingsService.get().removeSshKey((packet as IRemoveSshKeyPacket).fingerprint)));
        } else if (packet.packetType === EPacketTypes.SET_LANGUAGE) {
            this.onSetLanguagePacket(packet as ISetLanguagePacket);
        } else if (packet.packetType === EPacketTypes.SET_ACTIVE_EXTENSION) {
            this.onSetActiveExtensionPacket(packet as ISetActiveExtensionPacket);
        } else if (packet.packetType === EPacketTypes.PREVIEW_TEAMS) {
            this.onPreviewTeamsPacket(packet as IPreviewTeamsPacket);
        }
    }

    private onExtensionPacket(con: WebSocketConnection, packet: IGamePacket): void {
        const entry = this.extensionPacketHandlers.get(packet.packetType);
        if (entry == null) {
            LoggerService.warn(`Ignoring packet ${packet.packetType}, which no extension handles`);
            return;
        }
        const isFromMaster = con === this.webSocketConnectionMaster;
        if (!isFromMaster && !entry.isFromScreens) {
            LoggerService.warn(`Ignoring packet ${packet.packetType} since only the master may send it`);
            return;
        }
        // not from a connection that never registered, e.g. any device on the box's WiFi
        if (!isFromMaster && ![...this.webSocketConnectionsScreens.values()].includes(con)) {
            LoggerService.warn(`Ignoring packet ${packet.packetType} from a connection that isn't a registered screen`);
            return;
        }
        entry.handler(packet, isFromMaster);
    }

    /**
     * The screens show their texts in the master's language
     */
    private onSetLanguagePacket(packet: ISetLanguagePacket): void {
        const language = LanguageHelper.normalize(packet.language);
        if (language == null) {
            LoggerService.warn(`Ignoring the unknown language ${packet.language}`);
            return;
        }
        this.language = language;
        this.sendToAllScreens<ISetLanguagePacket>({packetType: EPacketTypes.SET_LANGUAGE, language});
    }

    /**
     * The screens show the teams as soon as the master enters them, before the game is set up
     */
    private onPreviewTeamsPacket(packet: IPreviewTeamsPacket): void {
        if (this.currentStateInAutomaton !== EGameStates.WAITING_FOR_SETUP || this.activeExtensionId !== null) {
            return;
        }
        const teams = (Array.isArray(packet.teams) ? packet.teams : [])
            .filter(team => typeof team?.name === 'string' && team.name.trim() !== '')
            .slice(0, GameService.MAX_PREVIEW_TEAMS)
            .map(team => ({
                name: team.name.trim().slice(0, GameService.MAX_PREVIEW_NAME_LENGTH),
                color: BuzzerHelper.normalizeColor(team.color),
                ...(team.editing === true ? {editing: true} : {})
            }));
        const display = packet.display;
        this.setPreviewTeams(teams, display && typeof display.themeId === 'string' &&
            (!display.custom || isSnapshot(display.custom)) ? display : undefined);
    }

    private setPreviewTeams(teams: IPreviewTeam[], display?: IDisplayTheme): void {
        if (JSON.stringify(teams) === JSON.stringify(this.previewTeams) && JSON.stringify(display) === JSON.stringify(this.previewDisplay)) {
            return;
        }
        this.previewTeams = teams;
        this.previewDisplay = display;
        this.sendToAllScreens<IPreviewTeamsPacket>({packetType: EPacketTypes.PREVIEW_TEAMS, teams, display: display ?? this.lastDisplay});
    }

    /**
     * Switches an extension's mode on, or back to the quiz (null); only while no game is set up, since the mode takes
     * over the master and the screens
     */
    private onSetActiveExtensionPacket(packet: ISetActiveExtensionPacket): void {
        const extensionId = packet.extensionId ?? null;
        if (!this.modes.includes(extensionId ?? ModesHelper.QUIZ)) {
            LoggerService.warn(`Ignoring the mode of ${extensionId ?? 'the quiz'}, which this box doesn't run (${ModesHelper.KEY})`);
        } else if (extensionId !== null && !this.startedExtensionIds.has(extensionId)) {
            LoggerService.warn(`Ignoring the mode of ${extensionId}, which isn't a started extension`);
        } else if (this.currentStateInAutomaton !== EGameStates.WAITING_FOR_SETUP) {
            LoggerService.warn(`Ignoring the mode of ${extensionId ?? 'the quiz'}, since a game is set up`);
        } else if (extensionId !== this.activeExtensionId) {
            this.setRegistration(null);
            this.activeExtensionId = extensionId;
            LoggerService.log(`The mode is now ${extensionId ?? 'the quiz'}`);
            this.applyScreenMode();
            // the screens show the mode's pages now, not the teams the master was entering
            this.setPreviewTeams([]);
        }
        // the master is told in any case, so that it shows the mode that is on
        const answer = this.makeActiveExtensionPacket();
        this.sendToMaster<ISetActiveExtensionPacket>(answer);
        this.sendToAllScreens<ISetActiveExtensionPacket>(answer);
    }

    private isGameSetUp(): boolean {
        return this.isGameRunning() || this.currentStateInAutomaton === EGameStates.END;
    }

    /**
     * A game is set up and not over yet
     */
    private isGameRunning(): boolean {
        return [EGameStates.WAITING_FOR_START, EGameStates.PLAYING, EGameStates.LOST_MASTER].includes(this.currentStateInAutomaton);
    }

    /**
     * A running game whose master lost its connection waits for that device, see IRegisterMasterPacket.masterId;
     * another one that just tries to become the master (e.g. by itself, from the already-registered page) would grab it
     */
    private mayBecomeMaster(packet: IRegisterMasterPacket): boolean {
        return this.currentStateInAutomaton !== EGameStates.LOST_MASTER || !!packet.takeOver || packet.masterId === this.lastMasterId;
    }

    private makeAutosaveSnapshot() {
        return {teams: this.teams, gameState: this.currentGameState, finished: this.gameFinished};
    }

    private onMasterConnectionDestroy(): void {
        LoggerService.log('Connection to master was closed');
        // the teams it was entering are gone with it; a master that registers again sends them again
        this.setPreviewTeams([]);
        this.webSocketConnectionMaster = null;
        StorageService.get().revokeAccessToken();
        if (this.currentStateInAutomaton === EGameStates.WAITING_FOR_SETUP) {
            this.setNewState(EGameStates.WAITING_FOR_MASTER);
        } else if (this.currentStateInAutomaton === EGameStates.END) {
            this.resetServerData();
            this.setNewState(EGameStates.WAITING_FOR_MASTER);
            this.previousStateInAutomaton = null;
            // screens still show the scores of the ended game; reloading takes them back to waiting for the next one
            this.sendToAllScreens<IResetServerPacket>({packetType: EPacketTypes.RESET_SERVER});
        } else {
            const p = boardProgress(this.currentGameState);
            if (p?.stage === 'open') {
                p.stage = 'reading';
                UdpBuzzerService.get().discardPendingPresses();
                this.setKeypressLocked(true);
                this.publishBoard();
            }
            this.setNewState(EGameStates.LOST_MASTER);
            this.sendMasterConnectionStatus(false);
        }
    }

    private sendMasterConnectionStatus(connected: boolean): void {
        this.sendToAllScreens<IMasterConnectionStatusPacket>({packetType: EPacketTypes.MASTER_CONNECTION_STATUS, connected});
    }

    private setNewState(newState: EGameStates): void {
        LoggerService.log(`setting new state: ${EGameStates[newState]}`);
        this.previousStateInAutomaton = this.currentStateInAutomaton;
        if (this.currentStateInAutomaton === EGameStates.WAITING_FOR_SETUP) {
            // Also discard presses received during the closed start confirmation.
            this.registrationId = null;
            UdpBuzzerService.get().discardPendingPresses();
        }
        this.currentStateInAutomaton = newState;
        // the master can only install updates while setting up
        UpdateService.get().setPolling(newState === EGameStates.WAITING_FOR_SETUP);
        // they stay awake while a game is running
        UdpBuzzerService.get().sendStateToAll();
    }

    /**
     * The buzzers of the box, from config.json's "buzzers": browser keypresses press them (in dev and the test
     * environment), and so can an extension, see IExtensionHost
     */
    private getBoxBuzzers(): IBuzzer[] {
        if (this.boxBuzzers == null) {
            const keys = ConfigService.get().buzzers.map(buzzer => buzzer.key);
            if (new Set(keys).size !== keys.length) {
                throw new Error("Cannot use the same key bind more than once");
            }
            this.boxBuzzers = ConfigService.get().buzzers.map(buzzer => ({
                name: buzzer.name,
                id: Uuid.v4(),
                keyBind: buzzer.key,
                type: 'serial',
                // optional in the config, so missing from its type
                color: BuzzerHelper.normalizeColor((buzzer as {color?: string}).color)
            }));
        }
        return this.boxBuzzers;
    }

    /**
     * Only while something can press them: the browser keypresses, or an extension (e.g. one for wired buzzers). A
     * box without either offers only the wireless buzzers.
     */
    private areBoxBuzzersEnabled(): boolean {
        return !!ConfigService.get().enableBrowserKeypressEvents || this.areBoxBuzzersEnabledByExtension;
    }

    /**
     * The buzzers of the box and the UDP buzzers found so far, which are only ever appended, so each keeps its index
     */
    private getAvailableBuzzers(): IBuzzer[] {
        return [...(this.areBoxBuzzersEnabled() ? this.getBoxBuzzers() : []), ...UdpBuzzerService.get().getBuzzers()];
    }

    private sendPresetupAvailableInfo(): void {
        this.sendToMaster<IPresetupAvailableInfoPacket>({
            packetType: EPacketTypes.PRESETUP_AVAILABLE_INFO,
            availableBuzzers: this.getAvailableBuzzers(),
            analogBuzzers: this.areBoxBuzzersEnabled()
        });
    }

    private async checkSetup(con: WebSocketConnection, packet: ISetupPacket): Promise<void> {
        if (this.checkingSetup || this.currentStateInAutomaton !== EGameStates.WAITING_FOR_SETUP) { return; }
        this.checkingSetup = true;
        try {
            const ref = packet.storage;
            if (ref) {
                const storage = StorageService.get();
                await storage.withVersionLock(async () => {
                    const game = await storage.getVersion(ref.locationId, ref.gameName, String(ref.gameVersion));
                    if (!packet.rounds || Rounds.startBlock(game.rounds)) { throw new Error('Unplayable version'); }
                    const root = ref.locationId === StorageApiHelper.BOX_LOCATION_ID ? '/' + StorageApiHelper.BOX_MEDIA_FOLDER
                        : '/' + ref.locationId.slice(StorageApiHelper.USB_LOCATION_ID_PREFIX.length) + '/' + StorageApiHelper.GAMES_FOLDER_ON_USB;
                    const path = StorageApiHelper.encodePath(StorageApiHelper.getGameMediaPath(root, ref.gameName)) + '/';
                    const base = new URL(packet.mediaBase);
                    if (!['http:', 'https:'].includes(base.protocol) || !base.pathname.endsWith(path)) { throw new Error('Invalid media base'); }
                    const rounds = Rounds.playable(game, packet.mediaBase);
                    if (!isEqual(JSON.parse(JSON.stringify(rounds)), packet.rounds) || !ScoringHelper.isSame(packet.scoring,
                        game.scoring ?? packet.currentGameState?.scoring)) { throw new Error('Reload changed game'); }
                    if (!packet.isNewState) {
                        const saved = await storage.getState(ref.locationId, ref.gameName, ref.stateName);
                        if (saved.gameVersion !== game.version || !packet.currentGameState
                            || !Rounds.matches(saved.gameState, Rounds.context(packet.currentGameState))
                            || saved.gameState.phase !== packet.currentGameState.phase) { throw new Error('Reload state'); }
                        if (rounds.some(r => r.mode === 'jeopardy')) {
                            this.restoreBoardGame(packet, saved.gameState, saved.teams);
                        }
                    } else if (packet.currentGameState) { throw new Error('Unexpected state'); }
                    packet.rounds = rounds;
                    // Store the draw before acknowledging the setup. Other starts are serialized by the version lock.
                    if (packet.isNewState && rounds.some(r => r.mode === 'jeopardy')) {
                        if (con !== this.webSocketConnectionMaster || this.activeExtensionId !== null
                            || packet.teams.length < 2 || BuzzerHelper.isMixed(packet.teams.map(t => t.buzzerId))) {
                            throw new Error('Invalid board setup');
                        }
                        const state = this.makeInitialGameState();
                        if (!isSnapshot(packet.customTheme)) { delete packet.customTheme; }
                        GameStateHelper.applySetup(state, packet);
                        state.oneTryPerTile = packet.oneTryPerTile !== false;
                        Rounds.init(state, rounds, 'welcome', 0, Math.random);
                        state.setBuzzerLock = true;
                        ref.stateName = await storage.makeUniqueStateName(ref.locationId, ref.gameName, ref.stateName);
                        if (con !== this.webSocketConnectionMaster) { return; }
                        const time = ClockService.get().nowAsIsoString();
                        await storage.writeState(ref, {formatVersion: CURRENT_GAME_FORMAT_VERSION, kind: 'state',
                            gameVersion: ref.gameVersion, createdAt: time, updatedAt: time, finished: false,
                            teams: packet.teams, gameState: state});
                        packet.currentGameState = state;
                        packet.isNewState = false;
                    }
                    this.acceptSetup(con, packet);
                });
            } else {
                if (!packet.rounds) { throw new Error('Reload master'); }
                Rounds.validate(packet.rounds);
                // A board must have a version and durable state. The storage-free path is for legacy quizzes.
                if (packet.rounds.some(r => r.mode !== 'classic') || Rounds.startBlock(packet.rounds)
                    || Rounds.reserveCount(packet.rounds)) { throw new Error('Invalid rounds'); }
                this.acceptSetup(con, packet);
            }
        } catch (e) {
            LoggerService.warn('Rejected setup: ' + e);
            if (con === this.webSocketConnectionMaster) {
                this.sendToMaster(PacketHelper.makeResponsePacket(EPacketTypes.SETUP_GAME, false, 'Reload game'));
            }
        } finally { this.checkingSetup = false; }
    }

    /** Board progress, draws and pending attempts come from storage even when the box's port IDs changed. */
    private restoreBoardGame(packet: ISetupPacket, saved: IGameState, teams: ITeam[]): void {
        const remap = (id: string) => {
            const old = teams.find(t => t.teamId === id);
            if (!old) { return undefined; }
            return packet.teams.find(t => BuzzerHelper.isUdpBuzzerId(old.buzzerId)
                ? t.buzzerId === old.buzzerId : !BuzzerHelper.isUdpBuzzerId(t.buzzerId) && t.buzzerIndex === old.buzzerIndex)?.teamId;
        };
        for (const team of packet.teams) {
            team.points = teams.find(old => remap(old.teamId) === team.teamId)?.points ?? 0;
        }
        saved.markedTeamIds = (saved.markedTeamIds ?? []).map(remap).filter(Boolean);
        saved.lockedOutTeamIds = (saved.lockedOutTeamIds ?? []).map(remap).filter(Boolean);
        saved.gradedTeamId = remap(saved.gradedTeamId);
        for (const p of saved.roundProgress) {
            if (p.mode !== 'jeopardy') { continue; }
            p.pickingTeamId = remap(p.pickingTeamId) ?? null;
            p.winnerId = remap(p.winnerId);
            if (p.stage === 'open' || (p.stage === 'buzzed' && !saved.markedTeamIds.length)) {
                p.stage = 'reading';
            }
        }
        packet.currentGameState = saved;
    }

    private acceptSetup(con: WebSocketConnection, packet: ISetupPacket): void {
        if (con !== this.webSocketConnectionMaster || this.currentStateInAutomaton !== EGameStates.WAITING_FOR_SETUP) { return; }
        const state = packet.currentGameState;
        if (state) {
            state.currentQuestionNumber = Rounds.index(state, packet.rounds);
            state.welcome = state.phase === 'welcome';
        }
        const active = packet.rounds.find(r => r.id === state?.currentRoundId) ?? packet.rounds[0];
        const q = active.mode === 'jeopardy' && state && drawnQuestion(active, boardProgress(state));
        packet.questions = active.mode === 'classic' ? active.questions : q ? [q] : [];
        this.onSetupGamePackage(packet);
    }

    private onSetupGamePackage(packet: ISetupPacket): void {
        if (this.currentStateInAutomaton !== EGameStates.WAITING_FOR_SETUP) {
            return;
        }
        if (this.activeExtensionId !== null) {
            LoggerService.warn(`Ignoring a setup while the mode of ${this.activeExtensionId} is on`);
            this.sendToMaster<IResponsePacket>(PacketHelper.makeResponsePacket(packet.packetType, false, `The mode of ${this.activeExtensionId} is on`));
            return;
        }
        let packetOk = true;
        // check if at least two teams are defined
        if (packet.teams.length < 2) {
            packetOk = false;
        }
        if (BuzzerHelper.isMixed(packet.teams.map(team => team.buzzerId))) {
            LoggerService.warn('Ignoring a setup with teams on the buzzers of the box and on UDP buzzers');
            packetOk = false;
        }

        const responsePacket: IResponsePacket = {
            packetType: EPacketTypes.RESPONSE_PACKET,
            responseTo: EPacketTypes.SETUP_GAME,
            wasSuccessful: packetOk
        }

        if (packetOk) {
            // the screens show the game's teams from now on
            this.previewTeams = [];
            this.previewDisplay = undefined;
            this.teams = packet.teams;
            this.applyBuzzerColors(this.teams);
            this.rounds = packet.rounds;
            this.continued = !!packet.currentGameState;
            this.questions = packet.questions;
            // a new game is set up without a game state; a loaded save may lack fields added since it was made
            this.currentGameState = {...this.makeInitialGameState(), ...packet.currentGameState};
            // A saved lock from all teams being out is not a pending buzz.
            this.keypressLocked = !!this.currentGameState.setBuzzerLock && !!this.currentGameState.markedTeamIds?.length;
            // theme, scoring, welcome screen and name; saved with the state, so a continued game keeps them
            if (!isSnapshot(packet.customTheme)) {
                delete packet.customTheme;
            }
            GameStateHelper.applySetup(this.currentGameState, packet);
            if (!packet.currentGameState) { Rounds.init(this.currentGameState, this.rounds, 'welcome'); }
            const p = boardProgress(this.currentGameState);
            if (p) { this.keypressLocked = p.stage !== 'open'; }
            if (this.currentGameState.phase !== 'question') { this.keypressLocked = true; }
            this.setTeamLockouts(this.currentGameState.lockedOutTeamIds.filter(id => !!this.findTeam(id)));
            const {themeId, customTheme} = this.currentGameState;
            this.lastDisplay = {themeId: themeId ?? 'studio', custom: customTheme};
            if (customTheme && !customTheme.source && packet.storage) {
                const {locationId, gameName} = packet.storage;
                const games = locationId === StorageApiHelper.BOX_LOCATION_ID ? '/' + StorageApiHelper.BOX_MEDIA_FOLDER
                    : '/' + locationId.slice(StorageApiHelper.USB_LOCATION_ID_PREFIX.length) + '/' + StorageApiHelper.GAMES_FOLDER_ON_USB;
                this.lastDisplay.mediaRoot = StorageApiHelper.getGameMediaPath(games, gameName) + '/' + THEME_MEDIA_FOLDER;
            }
            this.resumesRunningGame = false;
            this.gameFinished = false;
            // a continued game may have a team marked
            UdpBuzzerService.get().sendStateToAll();
            this.setNewState(EGameStates.WAITING_FOR_START);
            if (packet.storage != null) {
                AutosaveService.get().begin(packet.storage, !!packet.isNewState, this.makeAutosaveSnapshot.bind(this));
            } else {
                AutosaveService.get().end();
            }
        }
        if (packetOk && boardProgress(this.currentGameState)) { this.sendBoardToMaster(); }
        this.sendToMaster<IResponsePacket>(responsePacket);

        this.sendToAllScreens<IDataForScreenPacket>(this.makeInitDataForScreen())
    }

    private onRegisterMasterPacket(con: WebSocketConnection, sub: Subscription, packet: IRegisterMasterPacket): void {
        if (con === this.webSocketConnectionMaster) {
            // the master sent this twice, e.g. once more after a reconnect; refusing would close its own connection
            this.sendToMaster<IResponsePacket>(PacketHelper.makeResponsePacket(packet.packetType, true));
            if (this.currentStateInAutomaton === EGameStates.WAITING_FOR_SETUP) {
                this.sendPresetupAvailableInfo();
            }
            return;
        }
        const wouldBecomeMaster = (this.webSocketConnectionMaster == null || !!packet.takeOver) && this.mayBecomeMaster(packet);
        if (wouldBecomeMaster) {
            // only one with the master PIN may, see MasterAccessHelper; the master stays until then
            const access = MasterAccessService.get().check(con.getRemoteAddress(), con.isFromBoxItself(), packet.pin, packet.masterToken);
            if (!access.isAllowed) {
                con.send<IResponsePacket>({
                    ...PacketHelper.makeResponsePacket(packet.packetType, false, 'The master PIN is needed'),
                    isGameRunning: this.isGameRunning(),
                    pinRefusal: access.refusal,
                    retryAfterSeconds: access.retryAfterSeconds
                });
                con.close();
                sub.unsubscribe();
                return;
            }
        }
        if (this.webSocketConnectionMaster != null && packet.takeOver) {
            this.dropMaster();
        }
        if (this.webSocketConnectionMaster == null && this.mayBecomeMaster(packet)) {
            this.webSocketConnectionMaster = con;
            this.lastMasterId = packet.masterId;
            ClockService.get().setClientTime(packet.clientTime);
            // before anything else, so that it can get back in after a lost connection
            this.sendToMaster<IMasterAccessPacket>({
                packetType: EPacketTypes.MASTER_ACCESS,
                token: MasterAccessService.get().issueToken(packet.masterToken)
            });
            // before anything that takes the master to pages that use the storage
            this.sendToMaster<IStorageAccessPacket>({
                packetType: EPacketTypes.STORAGE_ACCESS,
                token: StorageService.get().issueAccessToken()
            });
            // TODO: maybe also allow EGameStates.END as state for this one?
            if (this.currentStateInAutomaton === EGameStates.WAITING_FOR_MASTER) {
                this.sendToMaster<IResponsePacket>(PacketHelper.makeResponsePacket(packet.packetType, true));
                this.setNewState(EGameStates.WAITING_FOR_SETUP);
                this.sendPresetupAvailableInfo();
            } else if (this.currentStateInAutomaton === EGameStates.LOST_MASTER) {
                if (this.previousStateInAutomaton === EGameStates.WAITING_FOR_START || this.previousStateInAutomaton === EGameStates.PLAYING) {
                    // a master leaving again before restarting keeps resuming the running game
                    if (this.previousStateInAutomaton === EGameStates.PLAYING) {
                        this.resumesRunningGame = true;
                    }
                    this.setNewState(EGameStates.WAITING_FOR_START);
                    this.sendToMaster<INewMasterAccepted>({
                        packetType: EPacketTypes.NEW_MASTER_ACCEPTED,
                        serverState: EGameStates.WAITING_FOR_START,
                        teams: this.teams,
                        rounds: this.rounds, questions: this.questions,
                        currentGameState: this.currentGameState,
                        availableBuzzers: this.getAvailableBuzzers()
                    })
                }
            }

            this.webSocketConnectionMaster.addOnCloseCallback(() => {
                // a master that was taken over from is no longer the master when its connection closes at last
                if (this.webSocketConnectionMaster === con) {
                    this.onMasterConnectionDestroy();
                }
            });
            this.webSocketConnectionMaster.addOnCloseCallback(() => sub.unsubscribe());
            this.sendToMaster<IUpdateInfoPacket>(UpdateService.get().getInfo());
            this.sendToMaster<IAutosaveInfoPacket>(AutosaveService.get().getInfo());
            this.sendToMaster<IUsbBuzzersPacket>({
                packetType: EPacketTypes.USB_BUZZERS,
                buzzers: BuzzerProvisioningService.get().getBuzzers()
            });
            // after the presetup data, so that a master that rejoins goes back to the mode's pages
            this.sendToMaster<ISetActiveExtensionPacket>(this.makeActiveExtensionPacket());
        } else {
            con.send<IResponsePacket>({
                ...PacketHelper.makeResponsePacket(packet.packetType, false, 'Another master is connected'),
                isGameRunning: this.isGameRunning()
            });
            con.close();
            sub.unsubscribe();
        }
    }

    /**
     * Lets another device take over: the master is told and dropped right away, as if its connection was lost, since
     * the connection may take a while to close (or never answer again, if the device left the WiFi)
     */
    private dropMaster(): void {
        const oldMaster = this.webSocketConnectionMaster;
        LoggerService.log('Another device takes over as master');
        oldMaster.send<IMasterTakenOverPacket>({packetType: EPacketTypes.MASTER_TAKEN_OVER});
        this.onMasterConnectionDestroy();
        oldMaster.close();
    }

    /**
     * Installing an update restarts the server, so it is only allowed while no game is set up
     */
    /**
     * An async handler that fails unexpectedly would end the server with an unhandled rejection; this logs it instead
     * and tells the master, which is waiting for the answer
     */
    private answerFailure(packet: IGamePacket, handling: Promise<void>): void {
        handling.catch(e => {
            LoggerService.error(`Could not handle packet ${packet.packetType}`, e);
            this.sendToMaster<IResponsePacket>(PacketHelper.makeResponsePacket(packet.packetType, false, `${e?.message ?? e}`));
        });
    }

    private async sendBoxSettings(): Promise<void> {
        this.sendToMaster<IBoxSettingsPacket>(await BoxSettingsService.get().read());
    }

    private async onSaveBoxSettingsPacket(packet: ISaveBoxSettingsPacket): Promise<void> {
        // the settings belong to the start page, where no game is set up
        const reason = this.currentStateInAutomaton !== EGameStates.WAITING_FOR_SETUP
            ? 'The settings can only be changed while no game is set up.'
            : await BoxSettingsService.get().save(packet.values);
        if (reason != null) {
            LoggerService.warn(`Not saving the box's settings: ${reason}`);
        }
        this.sendToMaster<IResponsePacket>(PacketHelper.makeResponsePacket(packet.packetType, reason == null, reason ?? undefined));
        await this.sendBoxSettings();
    }

    /**
     * Unlike the settings, the keys may change during a game: they don't touch it
     */
    private async onChangeSshKeysPacket(packet: IGamePacket, result: Promise<string | null>): Promise<void> {
        const reason = await result;
        if (reason != null) {
            LoggerService.warn(`Not changing the box's SSH keys: ${reason}`);
        }
        this.sendToMaster<IResponsePacket>(PacketHelper.makeResponsePacket(packet.packetType, reason == null, reason ?? undefined));
        await this.sendBoxSettings();
    }

    private async onRestartBoxPacket(packet: IGamePacket): Promise<void> {
        const reason = this.currentStateInAutomaton !== EGameStates.WAITING_FOR_SETUP
            ? 'The BuzzerBox can only be restarted while no game is set up.'
            : await BoxSettingsService.get().restart();
        if (reason != null) {
            LoggerService.warn(`Not restarting the box: ${reason}`);
        }
        this.sendToMaster<IResponsePacket>(PacketHelper.makeResponsePacket(packet.packetType, reason == null, reason ?? undefined));
    }

    private async onInstallUpdatePacket(packet: IInstallUpdatePacket): Promise<void> {
        const reason = this.currentStateInAutomaton !== EGameStates.WAITING_FOR_SETUP
            ? 'Updates can only be installed while no game is set up'
            : await UpdateService.get().install(packet.fileName, packet.allowUnsigned === true);
        if (reason != null) {
            LoggerService.warn(`Not installing update ${packet.fileName}: ${reason}`);
        }
        this.sendToMaster<IResponsePacket>(PacketHelper.makeResponsePacket(packet.packetType, reason == null, reason ?? undefined));
    }

    private onStartGamePacket(packet: IStartGamePacket): void {
        const isLegal = this.currentStateInAutomaton === EGameStates.WAITING_FOR_START;
        // a master that rejoined a running game restarts it: keep the media state the screens are showing
        const isRejoin = this.resumesRunningGame;
        if (isLegal) {
            this.setNewState(EGameStates.PLAYING);
            this.resumesRunningGame = false;
            this.sendMasterConnectionStatus(true);
        }
        this.sendToMaster<IResponsePacket>(PacketHelper.makeResponsePacket(packet.packetType, isLegal));
        if (isLegal && (isRejoin || this.continued) && this.currentGameState.mediaQuestionState) {
            this.onUpdateMediaStatePacket(PacketHelper.makeMediaStatePacketFromQuestionState(this.currentGameState.mediaQuestionState));
        } else if (isLegal && this.currentGameState.phase !== 'question') {
            // the welcome screen comes first: nobody may buzz yet, and the first question's media waits for it, see
            // onSetQuestionPacket()
            this.onSetBuzzerLockPacket(null, PacketHelper.makeBuzzerLockPacket(true));
            this.onUpdateMediaStatePacket(PacketHelper.makeMediaStatePacketFromQuestionState(PacketHelper.getDefaultMediaState()));
        } else if (isLegal) {
            let questionConfig = PacketHelper.getDefaultMediaState();
            if (this.getCurrentQuestion()?.initialConfig) {
                questionConfig = this.getCurrentQuestion().initialConfig;
            }
            this.currentGameState.mediaQuestionState = questionConfig;
            const mediaPacket: IUpdateMediaStatePacket = PacketHelper.makeMediaStatePacket(questionConfig.mediaState, questionConfig.questionState, questionConfig.answerState);
            this.onUpdateMediaStatePacket(mediaPacket);
        }
    }

    private onTeamSetPointsPacket(packet: ITeamSetPointsPacket): void {
        const team: ITeam = this.findTeam(packet.teamId);
        if (team != null) {
            team.points = packet.points;
        }
        this.sendToAllScreens<ITeamSetPointsPacket>(packet);
    }

    /**
     * Awards the team that buzzed the points of the question, twice them for a double answer, and takes them away for a
     * wrong one, as far as the game's scoring allows (IGameState.scoring). A correct answer solves the question: it
     * reveals the correct answer options and keeps the buzzers locked. A wrong one releases the buzzers for the other
     * teams.
     *
     * A question with several correct answer options (GameStateHelper.isMultiAnswerQuestion) goes on: a correct answer
     * whose option the master picked reveals only that one and releases the eligible buzzers, until all correct
     * answers are found. Without a picked option, a correct answer reveals none of them and ends the question.
     */
    private onGradeAnswerPacket(packet: IGradeAnswerPacket): void {
        const board = boardProgress(this.currentGameState);
        if (board) { this.gradeTile(board, packet); return; }
        const team: ITeam = this.findTeam(packet.teamId);
        if (team == null) {
            LoggerService.warn(`Can't grade the answer of unknown team ${packet.teamId}`);
            return;
        }
        const scoring = this.currentGameState.scoring;
        // A late grade must not exclude a team that has already lost its turn, or take another team's buzz.
        if (scoring?.lockAfterWrongAnswer && (!this.currentGameState.markedTeamIds?.includes(packet.teamId)
            || this.currentGameState.lockedOutTeamIds?.includes(packet.teamId)
            || GameStateHelper.isAnswerGraded(this.currentGameState, packet.teamId))) {
            return;
        }
        if (!ScoringHelper.isAllowed(packet.result, scoring)) {
            LoggerService.warn(`Ignoring a double grade of team ${packet.teamId}: this game has no double points`);
            return;
        }
        const question = this.getCurrentQuestion();
        const isCorrect = packet.result !== EGradeResults.WRONG;
        team.points = (team.points ?? 0) + classicRules.score(this.currentGameState, question, packet.result);
        const pointsPacket: ITeamSetPointsPacket = {packetType: EPacketTypes.TEAM_SET_POINTS, teamId: team.teamId, points: team.points};
        this.sendToMaster<ITeamSetPointsPacket>(pointsPacket);
        this.sendToAllScreens<ITeamSetPointsPacket>(pointsPacket);
        const isMultiAnswer = GameStateHelper.isMultiAnswerQuestion(question);
        // the answer the team gave lights up, or else for a correct answer all correct ones, unless there are several
        const givenAnswer = packet.answer ? question?.answers?.find(a => GameStateHelper.isSameAnswer(a, packet.answer)) : undefined;
        if (givenAnswer) {
            this.activateAnswer(givenAnswer);
        } else if (isCorrect && packet.revealCorrectAnswers && !isMultiAnswer) {
            (question?.answers ?? []).filter(a => a.isCorrect).forEach(a => this.activateAnswer(a));
        }
        const goesOn = isCorrect && isMultiAnswer && !!givenAnswer?.isCorrect
            && !GameStateHelper.areAllCorrectAnswersActivated(this.currentGameState, question);
        if (!isCorrect || goesOn) {
            this.unmarkAllTeams();
            if (packet.result === EGradeResults.WRONG && scoring?.lockAfterWrongAnswer) {
                // Publish the resulting lock and disable the input before releasing the controller.
                this.setTeamLockouts([...(this.currentGameState.lockedOutTeamIds ?? []), team.teamId], false);
            }
            this.releaseHardwareBuzzerLock();
        }
        GameStateHelper.applyGrade(this.currentGameState, packet);
        // the screens and the master flash the answers for a wrong one
        this.sendToMaster<IGradeAnswerPacket>(packet);
        this.sendToAllScreens<IGradeAnswerPacket>(packet);
    }

    private activateAnswer(answer: IAnswer): void {
        if ((this.currentGameState.activatedAnswers ?? []).some(a => GameStateHelper.isSameAnswer(a, answer))) {
            return;
        }
        const activatePacket = PacketHelper.makeAnswerSetSatePacket(EAnswerStates.ACTIVATE, answer);
        GameStateHelper.applyAnswerState(this.currentGameState, activatePacket);
        this.sendToMaster<IAnswerSetStatePacket>(activatePacket);
        this.sendToAllScreens<IAnswerSetStatePacket>(activatePacket);
    }

    /**
     * Renames, adds and removes teams of a game that is set up. Teams that stay keep their points, new ones start with
     * none. If the team that buzzed is removed, the buzzers are released.
     */
    private onUpdateTeamsPacket(packet: IUpdateTeamsPacket): void {
        if (this.currentStateInAutomaton !== EGameStates.WAITING_FOR_START && this.currentStateInAutomaton !== EGameStates.PLAYING) {
            return;
        }
        const buzzers = this.getAvailableBuzzers();
        const requestedTeams = Array.isArray(packet.teams) ? packet.teams : [];
        const newTeams: ITeam[] = [];
        for (const requested of requestedTeams) {
            const buzzerIndex = buzzers.findIndex(buzzer => buzzer.id === requested?.buzzerId);
            const name = typeof requested?.name === 'string' ? requested.name.trim() : '';
            if (buzzerIndex < 0 || name === '' || newTeams.some(team => team.buzzerId === requested.buzzerId)) {
                newTeams.length = 0;
                break;
            }
            const existingTeam = this.findTeam(requested.buzzerId);
            newTeams.push({
                name,
                buzzerId: requested.buzzerId,
                teamId: requested.buzzerId,
                buzzerIndex,
                points: existingTeam?.points ?? 0
            });
        }
        // like in the setup, a game needs at least two teams, all on the same kind of buzzers
        if (newTeams.length < 2 || BuzzerHelper.isMixed(newTeams.map(team => team.buzzerId))) {
            LoggerService.warn('Ignoring invalid teams', packet.teams);
            // let the master show the teams that are still in place
            this.sendToMaster<IUpdateTeamsPacket>({packetType: EPacketTypes.UPDATE_TEAMS, teams: this.teams});
            return;
        }
        this.teams = newTeams;
        this.applyBuzzerColors(this.teams);
        const isRemoved = (teamId: string) => !newTeams.some(team => team.teamId === teamId);
        const p = boardProgress(this.currentGameState);
        const wasLocked = this.currentGameState.setBuzzerLock;
        if (this.currentGameState.lockedOutTeamIds?.length) {
            this.setTeamLockouts(this.currentGameState.lockedOutTeamIds.filter(id => !isRemoved(id)));
        }
        if ((this.currentGameState.markedTeamIds ?? []).some(isRemoved)) {
            this.unmarkAllTeams();
            if (p?.stage === 'buzzed') { p.stage = 'open'; }
            this.releaseHardwareBuzzerLock();
        } else if (wasLocked && !this.isKeypressLocked()) {
            this.releaseHardwareBuzzerLock();
        }
        if (p) {
            if (isRemoved(p.pickingTeamId)) { p.pickingTeamId = null; }
            if (isRemoved(p.winnerId)) { delete p.winnerId; }
            this.publishBoard();
        }
        const updateTeamsPacket: IUpdateTeamsPacket = {packetType: EPacketTypes.UPDATE_TEAMS, teams: this.teams};
        this.sendToMaster<IUpdateTeamsPacket>(updateTeamsPacket);
        this.sendToAllScreens<IUpdateTeamsPacket>(updateTeamsPacket);
    }

    /**
     * Gives each team the color of its buzzer, so that the screens show it without knowing the buzzers
     * @return whether a team's color changed
     */
    private applyBuzzerColors(teams: ITeam[]): boolean {
        const buzzers = this.getAvailableBuzzers();
        let changed = false;
        for (const team of teams) {
            const color = buzzers.find(buzzer => buzzer.id === team.buzzerId)?.color;
            if (team.color !== color) {
                if (color == null) {
                    delete team.color;
                } else {
                    team.color = color;
                }
                changed = true;
            }
        }
        return changed;
    }

    // TODO move to some shared resource
    private findTeam(teamId: string): ITeam {
        for (const team of this.teams) {
            if (teamId === team.teamId) {
                return team;
            }
        }
    }

    private onAnswerSetStatePacket(packet: IAnswerSetStatePacket): void {
        GameStateHelper.applyAnswerState(this.currentGameState, packet);
        // once all correct answers are revealed the question is done, so the buzzers stay locked
        if (packet.state === EAnswerStates.ACTIVATE && !GameStateHelper.areAllCorrectAnswersActivated(this.currentGameState, this.getCurrentQuestion())) {
            this.unmarkAllTeams();
            this.releaseHardwareBuzzerLock();
        }
        this.sendToAllScreens(packet);
    }

    /**
     * Also ends the welcome screen, see IGameState.welcome
     */
    private onSetRound(packet: ISetRound): void {
        const state = this.currentGameState;
        const p = boardProgress(state);
        const i = this.rounds.findIndex(r => r.id === state.currentRoundId);
        const next = this.rounds[i + 1];
        if (i < 0 || !next || next.id !== packet.targetId || state.phase !== 'question'
            || (p ? p.stage !== 'board' || !boardRules.isLast(p.usedTileIds.length, this.boardRound.tiles.length)
                : !classicRules.isLast(state.currentQuestionNumber, this.questions.length))) { return; }
        state.roundProgress[i].completed = true;
        state.currentRoundId = next.id;
        state.phase = 'intermission';
        state.currentQuestionNumber = 0;
        this.questions = next.mode === 'classic' ? next.questions : [];
        this.publishNavigation({packetType: EPacketTypes.SET_ROUND, targetId: next.id});
    }

    private onSetQuestionPacket(packet: ISetQuestionPacket): void {
        const value = packet.set;
        const state = this.currentGameState;
        const starting = state.welcome || state.phase === 'intermission';
        if (boardProgress(state)) {
            if (!starting || value !== 0) { return; }
            state.phase = 'question';
            state.welcome = false;
            this.setTeamLockouts([], true);
            this.publishBoard();
            return;
        }
        if (!this.questions[value] || (starting ? value !== 0 :
            !classicRules.canMove(state.currentQuestionNumber, value, this.questions.length))) { return; }
        if (state.currentRoundId) {
            if (packet.targetId !== this.questions[value].id) { return; }
            state.roundProgress.find(p => p.roundId === state.currentRoundId).currentQuestionId = packet.targetId;
            state.phase = 'question';
        }
        state.welcome = false;
        state.currentQuestionNumber = value;
        this.publishNavigation({packetType: EPacketTypes.SET_QUESTION, set: value, targetId: packet.targetId});
    }

    private publishNavigation(packet: ISetQuestionPacket | ISetRound): void {
        const state = this.currentGameState;
        const paused = state.phase === 'intermission';
        GameStateHelper.resetQuestionProgress(state);
        state.navigationRevision = (state.navigationRevision ?? 0) + 1;
        state.mediaQuestionState = (!paused && this.getCurrentQuestion()?.initialConfig) || PacketHelper.getDefaultMediaState();
        state.setBuzzerLock = paused;
        packet.state = state;
        this.sendToMaster(packet);
        if (packet.packetType === EPacketTypes.SET_QUESTION) {
            this.sendToAllScreens<ISetQuestionPacket>({...packet, state: this.screenState(), screenQuestion: this.screenQuestion(this.getCurrentQuestion())});
        } else {
            this.sendToAllScreens({...packet, state: this.screenState()});
        }
        this.setTeamLockouts([], paused);
        if (!paused) { this.releaseHardwareBuzzerLock(); }
        this.onUpdateMediaStatePacket(PacketHelper.makeMediaStatePacketFromQuestionState(state.mediaQuestionState));
    }

    private getCurrentQuestionNumber(): number {
        return this.currentGameState.currentQuestionNumber;
    }

    private getCurrentQuestion(): IQuestion {
        return this.questions[this.getCurrentQuestionNumber()];
    }

    private getIdOfAnswer(answer: IAnswer): number {
        const answers = this.getCurrentQuestion().answers;
        for (let i = 0; i < answers.length; i++) {
            if (answers[i] === answer) {
                return i;
            }
        }
        // if the answer was not found in the current question, return some number less than zero
        return -1;
    }

    private onEndGamePacket(packet: IEndGamePacket): void {
        this.setNewState(EGameStates.END);
        this.notifyBuzzerLockouts([]);
        this.gameFinished = true;
        this.sendToAllScreens(packet);
    }

    private onRegisterScreenPacket(con: WebSocketConnection, sub: Subscription, packet: IRegisterScreenPacket): void {
        this.webSocketConnectionsScreens.set(packet.screenId, con);
        if (this.language != null) {
            con.send<ISetLanguagePacket>({packetType: EPacketTypes.SET_LANGUAGE, language: this.language});
        }
        con.send<ISetActiveExtensionPacket>(this.makeActiveExtensionPacket());
        if (!this.isGameSetUp() || this.currentStateInAutomaton === EGameStates.END) {
            con.send<IPreviewTeamsPacket>({packetType: EPacketTypes.PREVIEW_TEAMS, teams: this.previewTeams, display: this.previewDisplay ?? this.lastDisplay});
        }
        if (this.currentStateInAutomaton === EGameStates.WAITING_FOR_START || this.currentStateInAutomaton === EGameStates.LOST_MASTER || this.currentStateInAutomaton === EGameStates.PLAYING) {
            con.send<IDataForScreenPacket>(this.makeInitDataForScreen());
        }
        con.addOnCloseCallback(() => {
            con.close();
            sub.unsubscribe();
            this.webSocketConnectionsScreens.delete(packet.screenId);
        });
    }

    private sendToAllScreens<T extends IGamePacket>(packet: T): void {
        this.webSocketConnectionsScreens.forEach((con) => {
            con.send<T>(packet);
        })
    }

    private screenQuestion(q: IQuestion) {
        return {id: q.id, text: q.text, show: q.show, points: q.points, answers: q.show ? q.answers : [],
            mediaDetails: q.mediaDetails, initialConfig: q.initialConfig};
    }

    private get boardRound(): IJeopardyRound {
        return this.rounds.find(r => r.id === this.currentGameState.currentRoundId) as IJeopardyRound;
    }

    private onBoardCommand(command: BoardCommand, p: IBoardProgress): void {
        const round = this.boardRound;
        const state = this.currentGameState;
        switch (command.packetType) {
            case EPacketTypes.SET_PICKING_TEAM:
                if (p.stage !== 'board' || !this.findTeam(command.teamId)) { return; }
                p.pickingTeamId = command.teamId;
                break;
            case EPacketTypes.SET_BOARD_PAGE:
                if (p.stage !== 'board' || !Number.isInteger(command.page)
                    || command.page < 0 || command.page >= pageCount(round)) { return; }
                p.boardPage = command.page;
                break;
            case EPacketTypes.SELECT_QUESTION: {
                const tile = round.tiles.find(t => t.id === command.tileId);
                if (p.stage !== 'board' || !this.findTeam(p.pickingTeamId) || !tile
                    || tilePage(round, tile) !== p.boardPage || p.usedTileIds.includes(tile.id)) { return; }
                p.activeTileId = tile.id;
                p.currentQuestionId = p.drawByTile[tile.id];
                p.stage = 'reading';
                const question = drawnQuestion(round, p);
                this.questions = [question];
                GameStateHelper.resetQuestionProgress(state);
                state.mediaQuestionState = {...(question.initialConfig ?? PacketHelper.getDefaultMediaState())};
                this.setTeamLockouts([], true);
                break;
            }
            case EPacketTypes.OPEN_BUZZERS:
                if (p.stage !== 'reading') { return; }
                p.stage = 'open';
                UdpBuzzerService.get().discardPendingPresses();
                this.releaseHardwareBuzzerLock();
                break;
            case EPacketTypes.CLOSE_TILE:
                if (p.stage !== 'reading' && p.stage !== 'open') { return; }
                this.closeTile(p);
                break;
            case EPacketTypes.SHOW_SOLUTION:
                if (p.stage !== 'closed' || p.solutionRevealed) { return; }
                p.solutionRevealed = true;
                break;
            case EPacketTypes.RETURN_TO_BOARD:
                if (p.stage !== 'closed') { return; }
                p.stage = 'board';
                p.solutionRevealed = false;
                p.activeTileId = p.currentQuestionId = null;
                delete p.winnerId;
                GameStateHelper.resetQuestionProgress(state);
                state.mediaQuestionState = PacketHelper.getDefaultMediaState();
                this.questions = [];
                this.setTeamLockouts([], true);
                break;
            default: return;
        }
        this.publishBoard();
    }

    private closeTile(p: IBoardProgress, winner?: string): void {
        p.stage = 'closed';
        p.usedTileIds.push(p.activeTileId);
        if (winner) { p.winnerId = p.pickingTeamId = winner; }
        this.unmarkAllTeams();
        this.setTeamLockouts([], true);
        const media = this.currentGameState.mediaQuestionState;
        this.currentGameState.mediaQuestionState = {...media, fullscreen: false,
            mediaState: MediaHelper.isPlayable(this.getCurrentQuestion()?.mediaDetails) ? EMediaStates.PAUSED : media.mediaState};
    }

    private gradeTile(p: IBoardProgress, packet: IGradeAnswerPacket): void {
        const state = this.currentGameState;
        const team = this.findTeam(packet.teamId);
        if (p.stage !== 'buzzed' || !team || state.markedTeamIds[0] !== team.teamId || packet.attempt !== p.attempt
            || ![EGradeResults.CORRECT, EGradeResults.WRONG].includes(packet.result)) { return; }
        team.points = (team.points ?? 0) + boardRules.score(state, this.getCurrentQuestion(), packet.result);
        const points: ITeamSetPointsPacket = {packetType: EPacketTypes.TEAM_SET_POINTS, teamId: team.teamId, points: team.points};
        this.sendToMaster(points);
        this.sendToAllScreens(points);
        if (packet.result === EGradeResults.CORRECT) {
            this.closeTile(p, team.teamId);
        } else {
            p.stage = 'open';
            this.unmarkAllTeams();
            if (state.oneTryPerTile) { this.setTeamLockouts([...state.lockedOutTeamIds, team.teamId], false); }
            this.releaseHardwareBuzzerLock();
        }
        const grade: IGradeAnswerPacket = {packetType: EPacketTypes.GRADE_ANSWER, result: packet.result,
            teamId: team.teamId, revealCorrectAnswers: false};
        this.sendToMaster(grade);
        this.sendToAllScreens(grade);
        this.publishBoard();
    }

    /** Reuse the same projection on navigation, live updates and screen reconnects. */
    private screenState(): IGameState {
        const state = this.currentGameState;
        return {...state, roundProgress: state.roundProgress?.map(p => {
            if (p.mode === 'classic') { return p; }
            const {drawByTile, ...visible} = p;
            return visible;
        })};
    }

    private publicTile() {
        const p = boardProgress(this.currentGameState);
        if (!p?.activeTileId) { return undefined; }
        const q = this.getCurrentQuestion();
        return {...this.screenQuestion(q),
            answers: q.show ? q.answers.map(a => ({text: a.text, isCorrect: p.solutionRevealed && a.isCorrect})) : [],
            solution: p.solutionRevealed && !q.show ? q.solution : undefined};
    }

    private sendBoardToMaster(): void {
        this.sendToMaster<IBoardUpdate>({packetType: EPacketTypes.BOARD_STATE,
            state: this.currentGameState, question: this.questions[0] as IBoardUpdate['question']});
    }

    private publishBoard(): void {
        this.currentGameState.navigationRevision++;
        this.sendBoardToMaster();
        this.sendToAllScreens<IBoardUpdate>({packetType: EPacketTypes.BOARD_STATE, state: this.screenState(),
            question: this.publicTile()});
    }

    private makeInitDataForScreen(): IDataForScreenPacket {
        const question = this.publicTile();
        return {
            packetType: EPacketTypes.DATA_FOR_SCREEN,
            display: this.lastDisplay,
            masterConnected: this.currentStateInAutomaton !== EGameStates.LOST_MASTER && !this.resumesRunningGame,
            teams: this.teams,
            questions: question ? [question] : [],
            rounds: this.rounds?.map(r => r.mode === 'jeopardy'
                ? {id: r.id, mode: r.mode, name: r.name, unassignedQuestions: [], categories: r.categories,
                    levels: r.levels, tiles: r.tiles.map(({id, categoryId, levelId}) => ({id, categoryId, levelId, questions: []}))}
                : {id: r.id, mode: 'classic', name: r.name, unassignedQuestions: [],
                    questions: r.questions.map(q => this.currentGameState?.phase === 'question' && q.id === this.getCurrentQuestion()?.id
                        ? this.screenQuestion(q) : {id: q.id, text: '', show: false, answers: []})}),
            gameState: this.screenState()
        }
    }

    private onResetServerPacket(packet: IResetServerPacket): void {
        this.setNewState(EGameStates.WAITING_FOR_SETUP);
        this.sendPresetupAvailableInfo();
        this.sendToAllScreens(packet);
        if (packet.discardState) {
            AutosaveService.get().discard();
        }
        this.resetServerData();
    }

    private resetServerData(): void {
        // saves the game as it was, before it is cleared
        AutosaveService.get().end();
        this.teams = [];
        this.questions = [];
        this.rounds = [];
        this.currentGameState = this.makeInitialGameState();
        this.notifyBuzzerLockouts([]);
        this.releaseHardwareBuzzerLock();
        this.resumesRunningGame = false;
        UdpBuzzerService.get().sendStateToAll();
    }

    private makeInitialGameState(): IGameState {
        return {
            mediaQuestionState: {
                mediaState: EMediaStates.NO_MEDIA,
                questionState: EQuestionAnswerStates.SHOWN,
                answerState: EQuestionAnswerStates.WAIT_FOR_MEDIA
            },
            mediaVolume: PacketHelper.getDefaultMediaVolume(),
            currentQuestionNumber: 0,
            lockedOutTeamIds: [],
            markedTeamIds: [],
            loggedAnswers: [],
            activatedAnswers: [],
            setBuzzerLock: this.keypressLocked
        };
    }

    // TODO: create method to send to all screens AND master
    private onKeypressOnScreenPacket(packet: IKeypressOnScreenPacket): void {
        if (!ConfigService.get().enableBrowserKeypressEvents) {
            return;
        }
        if (packet.keyCode === ConfigService.get().softReleaseKey) {
            this.releaseFromBox();
            return;
        }
        const buzzer = this.getBoxBuzzers().find(b => b.keyBind === packet.keyCode);
        if (buzzer == null) {
            LoggerService.log("no buzzer for keycode " + packet.keyCode);
            return;
        }
        this.pressBuzzers([buzzer.id]);
    }

    /**
     * Releases the buzzers; origin is the extension that released them, which isn't told, see
     * IExtensionHost.onLockReleased
     */
    private releaseHardwareBuzzerLock(origin?: string) {
        const lockPacket: ISetBuzzerLockPacket = PacketHelper.makeBuzzerLockPacket(false);
        this.onSetBuzzerLockPacket(null, lockPacket, origin);
    }

    /**
     * The release on the box, see IExtensionHost.releaseFromBox
     */
    private releaseFromBox(extensionId?: string): void {
        if (!this.currentGameState.markedTeamIds?.length) {
            return;
        }
        const p = boardProgress(this.currentGameState);
        if (p && (p.stage !== 'buzzed' || this.currentStateInAutomaton !== EGameStates.PLAYING)) { return; }
        this.unmarkAllTeams();
        if (p) { p.stage = 'open'; }
        this.releaseHardwareBuzzerLock(extensionId);
        if (p) { this.publishBoard(); }
        if (this.isGameSetUp()) {
            AutosaveService.get().changed();
        }
    }

    private setKeypressLocked(locked: boolean): void {
        this.keypressLocked = locked;
        this.currentGameState.setBuzzerLock = this.isKeypressLocked();
        UdpBuzzerService.get().sendStateToAll();
    }

    private unmarkAllTeams(): void {
        const unmarkTeamsPacket: IMarkTeamPacket = PacketHelper.makeUnmarkAllTeamsPacket();
        GameStateHelper.applyMarkTeam(this.currentGameState, unmarkTeamsPacket);
        this.sendToMaster<IMarkTeamPacket>(unmarkTeamsPacket);
        this.sendToAllScreens<IMarkTeamPacket>(unmarkTeamsPacket);
        UdpBuzzerService.get().sendStateToAll();
    }

    /**
     * The master may be gone (e.g. while it reconnects), then there is nobody to tell
     */
    private sendToMaster<T extends IGamePacket>(packet: T): void {
        if (this.webSocketConnectionMaster != null) {
            this.webSocketConnectionMaster.send<T>(packet);
        }
    }

    private isKeypressLocked(): boolean {
        const p = boardProgress(this.currentGameState);
        if (p && (p.stage !== 'open' || this.currentStateInAutomaton !== EGameStates.PLAYING)) { return true; }
        return this.currentGameState?.phase === 'intermission' || this.currentGameState?.phase === 'welcome' || this.keypressLocked || (this.teams.length > 0 && this.teams.every(team =>
            this.currentGameState?.lockedOutTeamIds?.includes(team.teamId)));
    }

    private onUnlockTeams(packet: IUnlockTeams): void {
        const {lockoutRevision, lockedOutTeamIds} = this.currentGameState;
        if (this.currentStateInAutomaton !== EGameStates.PLAYING || !lockedOutTeamIds?.length
            || packet.lockoutRevision !== lockoutRevision
            || (packet.teamId !== null && !lockedOutTeamIds.includes(packet.teamId))) {
            return;
        }
        const wasLocked = this.isKeypressLocked();
        this.setTeamLockouts(packet.teamId === null ? [] : lockedOutTeamIds.filter(id => id !== packet.teamId));
        if (wasLocked && !this.isKeypressLocked()) {
            this.releaseHardwareBuzzerLock();
        }
    }

    // An unlock changes eligibility only. Grading and moving to a new question also end the current buzz.
    private setTeamLockouts(ids: string[], keepLocked = this.keypressLocked): void {
        // A pending radio window belongs to the previous set of eligible teams.
        UdpBuzzerService.get().discardPendingPresses();
        this.currentGameState.lockedOutTeamIds = ids;
        this.currentGameState.lockoutRevision = ++this.lockoutRevision;
        this.notifyBuzzerLockouts(this.teams.filter(t => ids.includes(t.teamId)).map(t => t.buzzerId));
        this.setKeypressLocked(keepLocked);
        const packet: ITeamLockoutsChanged = {
            packetType: EPacketTypes.TEAM_LOCKOUTS_CHANGED,
            ...(this.currentGameState.currentRoundId ? {navigation: Rounds.context(this.currentGameState)} : {}),
            currentQuestionNumber: this.getCurrentQuestionNumber(),
            lockoutRevision: this.lockoutRevision,
            lockedOutTeamIds: ids,
            setBuzzerLock: this.currentGameState.setBuzzerLock
        };
        this.sendToMaster(packet);
        this.sendToAllScreens(packet);
    }

    private notifyBuzzerLockouts(ids: string[]): void {
        for (const callback of this.lockoutCallbacks) {
            try {
                callback(ids);
            } catch (e) {
                LoggerService.error('An extension failed to update buzzer lockouts', e);
            }
        }
    }

    private onMarkTeamPacket(packet: IMarkTeamPacket): void {
        GameStateHelper.applyMarkTeam(this.currentGameState, packet);
        this.sendToMaster<IMarkTeamPacket>(packet);
        this.sendToAllScreens<IMarkTeamPacket>(packet);
        UdpBuzzerService.get().sendStateToAll();
    }

    private validateConfig(): boolean {
        // check that buzzers are present
        if (ConfigService.get().buzzers == null) {
            this.configInvalidReason = "No buzzers are configured";
            return false;
        }

        // check that at least 2 buzzers are present
        if (ConfigService.get().buzzers.length < 2) {
            this.configInvalidReason = "Less than two buzzers are configured";
            return false;
        }

        return true;
    }

    private onSetBuzzerLockPacket(con: WebSocketConnection, packet: ISetBuzzerLockPacket, origin?: string): void {
        this.setKeypressLocked(packet.setLock);
        packet = PacketHelper.makeBuzzerLockPacket(this.isKeypressLocked());
        // it is very likely, that the master already reloaded the page, thus this is null
        this.sendToMaster<ISetBuzzerLockPacket>(packet);
        this.sendToAllScreens<ISetBuzzerLockPacket>(packet);
        // e.g. the box's own lock is released too
        if (!packet.setLock) {
            for (const callback of this.lockReleasedCallbacks) {
                try {
                    callback(origin);
                } catch (e) {
                    LoggerService.error('An extension failed on the release of the buzzers', e);
                }
            }
        }
    }

    private onUpdateMediaStatePacket(packet: IUpdateMediaStatePacket): void {
        // remember the state so screens and masters that (re)connect get what is currently shown
        this.currentGameState.mediaQuestionState = packet.mediaQuestionState;
        this.sendToMaster<IUpdateMediaStatePacket>(packet);
        this.sendToAllScreens<IUpdateMediaStatePacket>(packet);
    }

    private onSetMediaVolumePacket(packet: ISetMediaVolumePacket): void {
        this.currentGameState.mediaVolume = packet.mediaVolume;
        this.sendToMaster<ISetMediaVolumePacket>(packet);
        this.sendToAllScreens<ISetMediaVolumePacket>(packet);
    }

    private lockOnTeam(team: ITeam) {
        ObjectHelper.ensureNotNull(team);
        const board = boardProgress(this.currentGameState);
        if (board) {
            board.stage = 'buzzed';
            board.attempt++;
        }
        this.setKeypressLocked(true);
        const markTeamPacket: IMarkTeamPacket = PacketHelper.makeMarkTeamPacket(team.teamId, true);
        GameStateHelper.applyMarkTeam(this.currentGameState, markTeamPacket);
        // the team's buzzer lights up
        UdpBuzzerService.get().sendStateToAll();
        // Publish the attempt and its team together, before the mark opens the grading dialog.
        if (board) { this.publishBoard(); }
        this.sendToMaster<IMarkTeamPacket>(markTeamPacket);
        const buzzerLockPacket = PacketHelper.makeBuzzerLockPacket(true);
        this.sendToMaster<ISetBuzzerLockPacket>(buzzerLockPacket)
        // only pause the media: keep question/answer visibility as it is, but leave fullscreen so the screens show who buzzed.
        // Only a video or audio that plays is paused. An image or slideshow keeps its state: PAUSED would hide it, as it
        // is what the master hides it with.
        const mediaQuestionState = this.currentGameState.mediaQuestionState;
        const isPlaying = (mediaQuestionState?.mediaState === EMediaStates.PLAYING
                || mediaQuestionState?.mediaState === EMediaStates.RESET)
            && MediaHelper.isPlayable(this.getCurrentQuestion()?.mediaDetails);
        const mediaStateUpdatePacket = PacketHelper.makeMediaStatePacketFromQuestionState({
            ...mediaQuestionState,
            mediaState: isPlaying ? EMediaStates.PAUSED : mediaQuestionState?.mediaState,
            fullscreen: false
        });
        this.onUpdateMediaStatePacket(mediaStateUpdatePacket);
        this.sendToAllScreens<IMarkTeamPacket>(markTeamPacket);
        this.sendToAllScreens<ISetBuzzerLockPacket>(buzzerLockPacket);
    }

    private setRegistration(id: number | null): void {
        if (id !== this.registrationId) {
            UdpBuzzerService.get().discardPendingPresses();
            this.registrationId = id;
        }
    }

    private pressBuzzers(buzzerIds: string[]): boolean {
        // A physical press while the preparing master reconnects must not block the next registration.
        // A running game with a disconnected master uses LOST_MASTER and retains its lock.
        if (this.currentStateInAutomaton === EGameStates.WAITING_FOR_MASTER && this.activeExtensionId === null) {
            return true;
        }
        if (this.currentStateInAutomaton === EGameStates.WAITING_FOR_SETUP && this.activeExtensionId === null) {
            if (this.registrationId !== null && buzzerIds.length) {
                this.sendToMaster<ITeamBuzzersPressed>({
                    packetType: EPacketTypes.TEAM_BUZZERS_PRESSED,
                    registrationId: this.registrationId,
                    buzzerType: BuzzerHelper.getType(buzzerIds[0]),
                    buzzerIds
                });
            }
            // Even a press during a start confirmation must not leave the controller locked.
            return true;
        }
        return this.pressInGame(buzzerIds);
    }

    // The earliest eligible team wins during play. Ignore locked presses and buzzers without teams.
    private pressInGame(buzzerIds: string[]): boolean {
        const p = boardProgress(this.currentGameState);
        if (this.isKeypressLocked()) {
            return !!p && p.stage !== 'buzzed';
        }
        for (const buzzerId of buzzerIds) {
            const team = this.teams.find(t => t.buzzerId === buzzerId);
            if (team != null && (p ? boardRules : classicRules).mayBuzz(this.currentGameState, team.teamId)) {
                this.lockOnTeam(team);
                if (this.isGameSetUp()) {
                    AutosaveService.get().changed();
                }
                return false;
            }
        }
        // Older analog controllers latch even on a disabled or unassigned input.
        return true;
    }

    /**
     * What a UDP buzzer shows: whether its team buzzed and is marked, and whether presses count. While a game with UDP
     * buzzers is running (also while its master is away), they stay awake.
     */
    private getUdpBuzzerState(buzzerId: string): IUdpBuzzerState {
        const team = this.teams.find(t => t.buzzerId === buzzerId);
        return {
            selected: team != null && (this.currentGameState.markedTeamIds ?? []).includes(team.teamId),
            locked: this.isKeypressLocked() || !!this.currentGameState.lockedOutTeamIds?.includes(team?.teamId),
            game: this.isGameRunning() && this.teams.some(t => BuzzerHelper.isUdpBuzzerId(t.buzzerId))
        };
    }
}
