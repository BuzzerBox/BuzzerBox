import {WebSocketConnection} from "../objects/web-socket-connection";
import {WebSocketService} from "./web-socket.service";
import {Observable, Subscription} from "rxjs";
import {
    EAnswerStates,
    EGameStates,
    EGradeResults,
    GameStateHelper,
    ModesHelper,
    GameFormatHelper,
    RoundRulesHelper,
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
    IRound,
    IRegisterMasterPacket,
    IRegisterScreenPacket,
    IResetServerPacket,
    IResponsePacket,
    ISetBuzzerLockPacket,
    ISetMediaVolumePacket,
    ISetQuestionPacket,
    ISetRoundPacket,
    ISelectQuestionPacket,
    ISetPickingTeamPacket,
    ISetWagerPacket,
    IFinalRoundProgress,
    IJeopardyRoundProgress,
    ISetupPacket,
    IStartGamePacket,
    IStorageAccessPacket,
    IMasterTakenOverPacket,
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
import {IExtensionHost, IServerExtension, TExtensionPacketHandler} from '../extensions/server-extension';

export class GameService {
    private static instance: GameService;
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
    private rounds: IRound[] = [];
    private currentGameState: IGameState;
    private keypressLocked = false;
    // whether the master that rejoined left a game that was already running, so starting it again continues it
    private resumesRunningGame = false;
    // whether the game was ended, for its saved state
    private gameFinished = false;
    // the buzzers the rules don't let buzz now, as the extensions last heard of them, see syncDisabledBuzzers()
    private disabledBuzzerIds: string[] = [];
    private readonly disabledBuzzersCallbacks: ((buzzerIds: string[]) => void)[] = [];
    private configInvalidReason: string;
    // what the master chose, which the screens follow; unknown until a master registered, and kept across games
    private language: TLanguage | undefined;
    // the extensions that started, see startExtensions()
    private readonly startedExtensionIds = new Set<string>();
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
            releaseFromBox: extensionId => this.releaseFromBox(extensionId),
            onLockReleased: callback => {
                this.lockReleasedCallbacks.push(callback);
            },
            onDisabledBuzzersChanged: callback => {
                this.disabledBuzzersCallbacks.push(callback);
                callback([...this.disabledBuzzerIds]);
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
            isModeEnabled: mode => this.isModeEnabled(mode)
        };
    }

    private onNewConnection(con: WebSocketConnection) {
        console.dir("new connection");

        // wait until the first packet to determine whether it is a master or a screen
        const sub = con.onMessage().subscribe((packet: IGamePacket) => {
            // a broken packet must not take the server and the running game down
            try {
                this.onPacket(con, sub, packet);
                this.syncDisabledBuzzers();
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
        } else if (packet.packetType === EPacketTypes.SETUP_GAME) {
            this.onSetupGamePackage(packet as ISetupPacket);
        } else if (packet.packetType === EPacketTypes.START_GAME) {
            this.onStartGamePacket(packet as IStartGamePacket);
        } else if (packet.packetType === EPacketTypes.TEAM_SET_POINTS) {
            this.onTeamSetPointsPacket(packet as ITeamSetPointsPacket);
        } else if (packet.packetType === EPacketTypes.ANSWER_SET_STATE) {
            this.onAnswerSetStatePacket(packet as IAnswerSetStatePacket);
        } else if (packet.packetType === EPacketTypes.SET_QUESTION) {
            this.onSetQuestionPacket(packet as ISetQuestionPacket);
        } else if (packet.packetType === EPacketTypes.SET_ROUND) {
            this.onSetRoundPacket(packet as ISetRoundPacket);
        } else if (packet.packetType === EPacketTypes.SELECT_QUESTION) {
            this.onSelectQuestionPacket(packet as ISelectQuestionPacket);
        } else if (packet.packetType === EPacketTypes.SET_PICKING_TEAM) {
            this.onSetPickingTeamPacket(packet as ISetPickingTeamPacket);
        } else if (packet.packetType === EPacketTypes.SET_WAGER) {
            this.onSetWagerPacket(packet as ISetWagerPacket);
        } else if (packet.packetType === EPacketTypes.END_GAME) {
            this.onEndGamePacket(packet as IEndGamePacket);
        } else if (packet.packetType === EPacketTypes.RESET_SERVER) {
            this.onResetServerPacket(packet as IResetServerPacket);
        } else if (packet.packetType === EPacketTypes.MARK_TEAM) {
            this.onMarkTeamPacket(packet as IMarkTeamPacket);
        } else if (packet.packetType === EPacketTypes.SET_BUZZER_LOCK) {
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
            this.activeExtensionId = extensionId;
            LoggerService.log(`The mode is now ${extensionId ?? 'the quiz'}`);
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
            this.setNewState(EGameStates.LOST_MASTER);
        }
    }

    private setNewState(newState: EGameStates): void {
        LoggerService.log(`setting new state: ${EGameStates[newState]}`);
        this.previousStateInAutomaton = this.currentStateInAutomaton;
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
        // the questions get IDs if they lack them, the same way as when a version is loaded
        const rounds = GameFormatHelper.checkRounds(packet.rounds);
        if (rounds == null) {
            LoggerService.warn('Ignoring a game with rounds this version can\'t play');
            packetOk = false;
        }

        const responsePacket: IResponsePacket = {
            packetType: EPacketTypes.RESPONSE_PACKET,
            responseTo: EPacketTypes.SETUP_GAME,
            wasSuccessful: packetOk
        }

        if (packetOk) {
            this.teams = packet.teams;
            this.applyBuzzerColors(this.teams);
            this.rounds = rounds;
            // a new game is set up without a game state; a loaded save may lack fields added since it was made
            this.currentGameState = GameFormatHelper.migrateGameState({...this.makeInitialGameState(), ...packet.currentGameState}, this.rounds);
            // a savegame can't lock the buzzers, only a buzzer press can
            this.currentGameState.setBuzzerLock = this.keypressLocked;
            // theme, scoring, welcome screen and name; saved with the state, so a continued game keeps them
            GameStateHelper.applySetup(this.currentGameState, packet);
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
        if (this.webSocketConnectionMaster != null && packet.takeOver) {
            this.dropMaster();
        }
        if (this.webSocketConnectionMaster == null && this.mayBecomeMaster(packet)) {
            this.webSocketConnectionMaster = con;
            this.lastMasterId = packet.masterId;
            ClockService.get().setClientTime(packet.clientTime);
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
                        rounds: this.rounds,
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
        }
        this.sendToMaster<IResponsePacket>(PacketHelper.makeResponsePacket(packet.packetType, isLegal));
        if (isLegal && isRejoin && this.currentGameState.mediaQuestionState) {
            this.onUpdateMediaStatePacket(PacketHelper.makeMediaStatePacketFromQuestionState(this.currentGameState.mediaQuestionState));
        } else if (isLegal && this.currentGameState.welcome) {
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
     * Awards the team that buzzed the points the rules of the round give, e.g. in a classic round the points of the
     * question, twice them for a double answer, and takes them away for a wrong one. A correct answer solves the
     * question: it reveals the correct answer options and keeps the buzzers locked. A wrong one releases the buzzers for
     * the other teams.
     */
    private onGradeAnswerPacket(packet: IGradeAnswerPacket): void {
        const team: ITeam = this.findTeam(packet.teamId);
        const round = this.getCurrentRound();
        if (team == null || round == null) {
            LoggerService.warn(`Can't grade the answer of unknown team ${packet.teamId}`);
            return;
        }
        const scoring = this.currentGameState.scoring;
        if (!ScoringHelper.isAllowed(packet.result, scoring)) {
            LoggerService.warn(`Ignoring a double grade of team ${packet.teamId}: this game has no double points`);
            return;
        }
        const rules = RoundRulesHelper.get(round);
        if (!rules.mayGrade(round, this.getCurrentProgress(), team.teamId, this.currentGameState.playOptions ?? {})) {
            LoggerService.warn(`The rules of the round don't let the answer of ${team.name} be graded now`);
            return;
        }
        const question = this.getCurrentQuestion();
        const isCorrect = packet.result !== EGradeResults.WRONG;
        team.points = (team.points ?? 0) + rules.getGradePoints(round, this.getCurrentProgress(), packet.result, team.teamId, scoring);
        // e.g. a correct answer closes a Jeopardy tile; the master and the screens do the same with the packet
        this.currentGameState.roundProgress[round.id] = rules.afterGrade(round, this.getCurrentProgress(), team.teamId, packet.result);
        const pointsPacket: ITeamSetPointsPacket = {packetType: EPacketTypes.TEAM_SET_POINTS, teamId: team.teamId, points: team.points};
        this.sendToMaster<ITeamSetPointsPacket>(pointsPacket);
        this.sendToAllScreens<ITeamSetPointsPacket>(pointsPacket);
        // the answer the team gave lights up, or else for a correct answer all correct ones
        const givenAnswer = packet.answer ? question?.answers?.find(a => GameStateHelper.isSameAnswer(a, packet.answer)) : undefined;
        if (givenAnswer) {
            this.activateAnswer(givenAnswer);
        } else if (isCorrect && packet.revealCorrectAnswers) {
            (question?.answers ?? []).filter(a => a.isCorrect).forEach(a => this.activateAnswer(a));
        }
        if (!isCorrect) {
            this.unmarkAllTeams();
            this.setKeypressLocked(false);
            // a team that is out for the tile is turned off before the others may buzz again
            this.syncDisabledBuzzers();
            this.releaseHardwareBuzzerLock();
        }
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
        if ((this.currentGameState.markedTeamIds ?? []).some(isRemoved)) {
            this.unmarkAllTeams();
            this.setKeypressLocked(false);
            this.releaseHardwareBuzzerLock();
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
            this.setKeypressLocked(false);
            this.releaseHardwareBuzzerLock();
        }
        this.sendToAllScreens(packet);
    }

    /**
     * Also ends the welcome screen, see IGameState.welcome
     */
    private onSetQuestionPacket(packet: ISetQuestionPacket): void {
        this.currentGameState.welcome = false;
        const round = this.getCurrentRound();
        const progress = round ? RoundRulesHelper.get(round).selectQuestion(round, this.getCurrentProgress(), packet.set) : null;
        if (progress != null) {
            this.currentGameState.roundProgress[round.id] = progress;
        }
        this.sendToAllScreens(packet);
        this.showCurrentQuestion();
    }

    /**
     * Goes on with another round, where it was left. Also ends the welcome screen, see IGameState.welcome
     */
    private onSetRoundPacket(packet: ISetRoundPacket): void {
        if (GameFormatHelper.getRound(this.rounds, packet.roundId) == null) {
            LoggerService.warn(`Ignoring unknown round ${packet.roundId}`);
            return;
        }
        this.currentGameState.welcome = false;
        this.currentGameState.currentRoundId = packet.roundId;
        this.sendToAllScreens(packet);
        this.showCurrentQuestion();
    }

    /**
     * Opens a tile of the Jeopardy board, or goes back to the board; shows the question of the final
     */
    private onSelectQuestionPacket(packet: ISelectQuestionPacket): void {
        const round = this.getCurrentRound();
        let progress: IJeopardyRoundProgress | IFinalRoundProgress | null = null;
        if (round?.mode === 'jeopardy') {
            progress = RoundRulesHelper.jeopardy.applySelectQuestion(round, this.getCurrentProgress() as IJeopardyRoundProgress, packet);
        } else if (round?.mode === 'final') {
            progress = RoundRulesHelper.final.applySelectQuestion(round, this.getCurrentProgress() as IFinalRoundProgress, packet);
        }
        if (progress == null) {
            LoggerService.warn(`Ignoring the selection of question ${packet.questionId}, which isn't on the board or is played`);
            return;
        }
        this.currentGameState.roundProgress[round.id] = progress;
        this.sendToAllScreens(packet);
        this.showCurrentQuestion();
    }

    /**
     * What a team wagers on a Daily Double or in the final, kept within what it may wager
     */
    private onSetWagerPacket(packet: ISetWagerPacket): void {
        const round = this.getCurrentRound();
        const team = this.findTeam(packet.teamId);
        let progress: IJeopardyRoundProgress | IFinalRoundProgress | null = null;
        if (team != null && round?.mode === 'jeopardy') {
            progress = RoundRulesHelper.jeopardy.applySetWager(round, this.getCurrentProgress() as IJeopardyRoundProgress, team.teamId, packet.wager, team.points ?? 0);
        } else if (team != null && round?.mode === 'final') {
            progress = RoundRulesHelper.final.applySetWager(round, this.getCurrentProgress() as IFinalRoundProgress, team.teamId, packet.wager, team.points ?? 0);
        }
        if (progress == null) {
            LoggerService.warn(`Ignoring the wager ${packet.wager} of team ${packet.teamId}`);
            return;
        }
        this.currentGameState.roundProgress[round.id] = progress;
        // the master and the screens take what was kept, which may be less than was asked for
        const wagerPacket = PacketHelper.makeSetWagerPacket(team.teamId, progress.wagers[team.teamId]);
        this.sendToMaster<ISetWagerPacket>(wagerPacket);
        this.sendToAllScreens<ISetWagerPacket>(wagerPacket);
    }

    private onSetPickingTeamPacket(packet: ISetPickingTeamPacket): void {
        const round = this.getCurrentRound();
        if (round?.mode !== 'jeopardy' || (packet.teamId != null && this.findTeam(packet.teamId) == null)) {
            LoggerService.warn(`Ignoring the picking team ${packet.teamId}`);
            return;
        }
        this.currentGameState.roundProgress[round.id] = RoundRulesHelper.jeopardy.applySetPickingTeam(this.getCurrentProgress() as IJeopardyRoundProgress, packet.teamId);
        this.sendToAllScreens(packet);
    }

    /**
     * Starts the question that is current now: from no progress, with the buzzers released and its media as it starts
     */
    private showCurrentQuestion(): void {
        GameStateHelper.resetQuestionProgress(this.currentGameState);
        const lockPacket: ISetBuzzerLockPacket = PacketHelper.makeBuzzerLockPacket(false);
        this.onSetBuzzerLockPacket(null, lockPacket);
        const questionConfig = this.getCurrentQuestion()?.initialConfig ?? PacketHelper.getDefaultMediaState();
        this.currentGameState.mediaQuestionState = questionConfig;
        const mediaPacket: IUpdateMediaStatePacket = PacketHelper.makeMediaStatePacket(questionConfig.mediaState, questionConfig.questionState, questionConfig.answerState);
        this.onUpdateMediaStatePacket(mediaPacket);
    }

    private getCurrentRound(): IRound | undefined {
        return GameFormatHelper.getCurrentRound(this.rounds, this.currentGameState);
    }

    private getCurrentProgress() {
        return GameFormatHelper.getCurrentProgress(this.currentGameState);
    }

    private getCurrentQuestion(): IQuestion | undefined {
        return GameFormatHelper.getCurrentQuestion(this.rounds, this.currentGameState);
    }

    /**
     * Whether the rules of the round let the team buzz now
     */
    private mayBuzz(team: ITeam): boolean {
        const round = this.getCurrentRound();
        return round != null && RoundRulesHelper.get(round).mayBuzz(round, this.getCurrentProgress(), team.teamId, this.currentGameState.playOptions ?? {});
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
        this.gameFinished = true;
        this.sendToAllScreens(packet);
    }

    private onRegisterScreenPacket(con: WebSocketConnection, sub: Subscription, packet: IRegisterScreenPacket): void {
        this.webSocketConnectionsScreens.set(packet.screenId, con);
        if (this.language != null) {
            con.send<ISetLanguagePacket>({packetType: EPacketTypes.SET_LANGUAGE, language: this.language});
        }
        con.send<ISetActiveExtensionPacket>(this.makeActiveExtensionPacket());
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

    private makeInitDataForScreen(): IDataForScreenPacket {
        return {
            packetType: EPacketTypes.DATA_FOR_SCREEN,
            teams: this.teams,
            // the notes are for the game master only
            rounds: GameFormatHelper.mapQuestions(this.rounds, ({notes, ...question}) => question),
            gameState: this.currentGameState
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
        this.rounds = [];
        this.setKeypressLocked(false)
        this.releaseHardwareBuzzerLock();
        this.resumesRunningGame = false;
        this.currentGameState = this.makeInitialGameState();
        UdpBuzzerService.get().sendStateToAll();
        // no game: every buzzer counts again
        this.syncDisabledBuzzers();
    }

    private makeInitialGameState(): IGameState {
        return {
            mediaQuestionState: {
                mediaState: EMediaStates.NO_MEDIA,
                questionState: EQuestionAnswerStates.SHOWN,
                answerState: EQuestionAnswerStates.WAIT_FOR_MEDIA
            },
            mediaVolume: PacketHelper.getDefaultMediaVolume(),
            currentRoundId: '',
            roundProgress: {},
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
            this.releaseHardwareBuzzerLock();
            this.unmarkAllTeams();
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
    private releaseFromBox(extensionId: string): void {
        this.unmarkAllTeams();
        this.setKeypressLocked(false);
        this.releaseHardwareBuzzerLock(extensionId);
        if (this.isGameSetUp()) {
            AutosaveService.get().changed();
        }
    }

    private setKeypressLocked(locked: boolean): void {
        this.keypressLocked = locked;
        this.currentGameState.setBuzzerLock = locked;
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
        return this.keypressLocked;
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
        this.setKeypressLocked(true);
        const markTeamPacket: IMarkTeamPacket = PacketHelper.makeMarkTeamPacket(team.teamId, true);
        GameStateHelper.applyMarkTeam(this.currentGameState, markTeamPacket);
        // the team's buzzer lights up
        UdpBuzzerService.get().sendStateToAll();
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

    /**
     * The earliest press that counts wins: buzzers without a team, or those of teams the rules of the round don't let
     * buzz now, don't block the others. Presses while the buzzers are locked don't count.
     */
    private pressBuzzers(buzzerIds: string[]): void {
        if (this.isKeypressLocked()) {
            return;
        }
        let wasRefused = false;
        for (const buzzerId of buzzerIds) {
            const team = this.teams.find(t => t.buzzerId === buzzerId);
            if (team != null && !this.mayBuzz(team)) {
                wasRefused = true;
                continue;
            }
            if (team != null) {
                this.lockOnTeam(team);
                this.syncDisabledBuzzers();
                if (this.isGameSetUp()) {
                    AutosaveService.get().changed();
                }
                return;
            }
        }
        if (wasRefused) {
            // the box locked on the team anyway, e.g. with firmware that can't turn buzzers off
            this.releaseHardwareBuzzerLock();
            return;
        }
        LoggerService.log(`no team found for buzzers ${buzzerIds.join(', ')}`);
    }

    /**
     * Tells the extensions, and the wireless buzzers, which buzzers the rules of the round don't let buzz now, e.g. of
     * a team that answered the open tile wrong, so that they can turn them off: pressing them then neither locks the
     * box nor lights them up. Called after every packet and buzzer press; it only tells them of a change.
     */
    private syncDisabledBuzzers(): void {
        const disabled = this.isGameRunning()
            ? this.teams.filter(team => team.buzzerId != null && !this.mayBuzz(team)).map(team => team.buzzerId).sort()
            : [];
        if (disabled.join('\n') === this.disabledBuzzerIds.join('\n')) {
            return;
        }
        this.disabledBuzzerIds = disabled;
        for (const callback of this.disabledBuzzersCallbacks) {
            try {
                callback([...disabled]);
            } catch (e) {
                LoggerService.error('An extension failed to turn buzzers off', e);
            }
        }
        UdpBuzzerService.get().sendStateToAll();
    }

    /**
     * What a UDP buzzer shows: whether its team buzzed and is marked, and whether presses count. While a game with UDP
     * buzzers is running (also while its master is away), they stay awake.
     */
    private getUdpBuzzerState(buzzerId: string): IUdpBuzzerState {
        const team = this.teams.find(t => t.buzzerId === buzzerId);
        return {
            selected: team != null && (this.currentGameState.markedTeamIds ?? []).includes(team.teamId),
            // a team the rules don't let buzz now can't, e.g. on a tile it answered wrong
            locked: this.keypressLocked || (team != null && this.isGameRunning() && !this.mayBuzz(team)),
            game: this.isGameRunning() && this.teams.some(t => BuzzerHelper.isUdpBuzzerId(t.buzzerId))
        };
    }
}
