import {IGamePacket, IBuzzer} from '../../shared/shared';

/**
 * A part of the server that isn't in this repository's core, e.g. a kind of buzzer that only some boxes have. The
 * server starts each extension once, after its own services (see startServer in app.ts), and hands it an
 * IExtensionHost, through which it takes part in the game. See docs/extensions.md.
 */
export interface IServerExtension {
    /** Unique and stable, e.g. 'serial-buzzers'; also tells the host who released the buzzers, see onLockReleased */
    readonly id: string;

    /**
     * Whether the extension brings a mode of its own (its client part's IClientExtensionMode, with the same ID). Only
     * these are modes the box can run (MODES in buzzerbox.txt, see ModesHelper) and switch to; the server doesn't see
     * the client's extensions, so it goes by this.
     */
    readonly hasMode?: boolean;

    /**
     * The TV's resolution while the extension's mode is on, in SCREEN_MODE's format (e.g. "1280x720@60", or "auto"),
     * or undefined for SCREEN_MODE of buzzerbox.txt. Asked after start() and whenever the mode is switched on; the
     * box's kiosk then sets it on the TV (see ScreenModeService), and SCREEN_MODE again once the mode is off. E.g. a
     * mode that draws more than the quiz may ask for less than Full HD on the Raspberry Pi.
     */
    screenMode?(): string | undefined;

    start(host: IExtensionHost): void;
}

/**
 * Handles a packet of an extension, see IExtensionHost.registerPacketHandler
 */
export type TExtensionPacketHandler = (packet: IGamePacket, isFromMaster: boolean) => void;

/**
 * What the server offers an extension. It's all an extension needs to know of the game: it doesn't reach into the
 * services of the core.
 */
export interface IExtensionHost {
    /**
     * The buzzers of the box: those of config.json's "buzzers", which browser keypresses press in dev. The master
     * only offers them while something can press them, i.e. when the browser keypresses are on or an extension
     * called enableBoxBuzzers(). Their IDs stay the same while the server runs, and their order is the config's.
     */
    getBoxBuzzers(): IBuzzer[];

    /**
     * Offers the buzzers of the box to the master, since this extension presses them
     */
    enableBoxBuzzers(): void;

    /**
     * True when the controller must release immediately, including a rejected input during open play.
     */
    pressBuzzer(buzzerId: string): boolean;

    /**
     * The release on the box (e.g. its button) released the buzzers: like the master's release, without a grade. The
     * extension doesn't hear of it through onLockReleased, since it released them itself.
     */
    releaseFromBox(extensionId: string): void;

    /**
     * Calls back whenever the buzzers are released: by the master, by the game (a new question, a wrong answer, a
     * reset) or by an extension, whose ID is the origin (undefined for the others).
     */
    onLockReleased(callback: (origin: string | undefined) => void): void;

    /** The complete set of buzzer IDs disabled for this question, independent of the current buzz. */
    onBuzzerLockoutsChanged(callback: (buzzerIds: string[]) => void): void;

    /**
     * The value of a setting of buzzerbox.txt as the box applied it when the server started (see BoxSettingsService),
     * or undefined. An extension's own settings are registered with BoxSettingsHelper.register().
     */
    getBoxSetting(key: string): string | undefined;

    /**
     * Handles the packets of one of the extension's own packet types, which start at
     * PacketTypeHelper.FIRST_EXTENSION_PACKET_TYPE so that they never clash with the core's. Like the core's, they
     * are only taken from the master, unless isFromScreens is set: then also from the screens that registered. A
     * connection that registered as neither (e.g. a device on the box's WiFi that only opened the WebSocket) is never
     * heard.
     */
    registerPacketHandler(packetType: number, handler: TExtensionPacketHandler, options?: {isFromScreens?: boolean}): void;

    sendToMaster(packet: IGamePacket): void;

    sendToAllScreens(packet: IGamePacket): void;

    /** A game is set up and not over yet */
    isGameRunning(): boolean;

    /**
     * The ID of the extension whose mode is on, or null for the quiz (see ISetActiveExtensionPacket). The master
     * switches it; an extension only finds out which one is on.
     */
    getActiveExtension(): string | null;

    /**
     * Whether the box runs that mode (MODES of buzzerbox.txt, see ModesHelper): ModesHelper.QUIZ ("buzzer") for the
     * quiz with its buzzers, or an extension's ID. True for every mode on a box that doesn't say.
     */
    isModeEnabled(mode: string): boolean;

    /**
     * Whether the token is the master's (IMasterAccessPacket, see MasterAccessHelper), e.g. for packets or requests that
     * only the master may send. The master's client hands it to the extensions' pages (GameService.getMasterToken()).
     * It stays valid while the master's connection is lost, until another device becomes the master or the server
     * restarts.
     */
    isMasterToken(token: string): boolean;
}
