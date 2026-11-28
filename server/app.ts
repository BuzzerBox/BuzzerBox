import {HttpServerService} from "./services/http-server.service";
import {GameService} from "./services/game.service";
import {ConfigService} from './services/config.service';
import {FileServerService} from "./services/file-server.service";
import {BuzzerProvisioningService} from "./services/buzzer-provisioning.service";
import {IServerExtension} from './extensions/server-extension';
import {BoxSettingsService} from './services/box-settings.service';
import {BoxSettingsHelper, ModesHelper} from '../shared/shared';
import {LoggerService} from './services/logger.service';

/**
 * Starts the server with the given extensions, see docs/extensions.md. main.ts starts it with the built-in ones; a
 * build with other extensions has a main of its own that calls this.
 */
export function startServer(extensions: IServerExtension[]): void {
    // MODES in buzzerbox.txt, as the box applied it, of the modes this build has (the quiz and the extensions with a
    // mode); without it, all of them. Resolved before anything starts, so that a MODES without a mode of this build
    // (e.g. a typo) runs the quiz with its buzzers, not without them.
    const modeIds = extensions.filter(extension => extension.hasMode).map(extension => extension.id);
    // what a box without MODES runs, which the master's settings page shows as the default (a box's settings.defaults,
    // which its image wrote, may say otherwise)
    BoxSettingsHelper.DEFAULTS[ModesHelper.KEY] = ModesHelper.resolve(undefined, modeIds).join(',');
    const configuredModes = ModesHelper.parse(BoxSettingsService.get().getAppliedSetting(ModesHelper.KEY));
    const modes = ModesHelper.resolve(configuredModes, modeIds);
    const ignored = (configuredModes ?? []).filter(mode => !modes.includes(mode));
    if (ignored.length > 0) {
        LoggerService.warn(`Ignoring ${ignored.join(', ')} of ${ModesHelper.KEY}, which ${ignored.length === 1 ? 'isn\'t a mode' : 'aren\'t modes'} of this build`);
    }
    // the wireless buzzers belong to the quiz; a box without it doesn't open their socket or look for them on USB
    if (!modes.includes(ModesHelper.QUIZ)) {
        LoggerService.log(`The box doesn't run the quiz (${ModesHelper.KEY}=${modes.join(',')}), so the wireless buzzers are off`);
        ConfigService.turnOffWirelessBuzzers();
    }
    const config = ConfigService.get();
    HttpServerService.get().start(config.server.port);
    FileServerService.get().start(config.fileServer.port, config.fileServer.localPath);
    GameService.startGame();
    GameService.get().startExtensions(extensions, modes);
    // looks for wireless buzzers plugged in over USB
    BuzzerProvisioningService.get();
}
