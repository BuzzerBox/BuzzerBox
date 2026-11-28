import {HttpServerService} from "./services/http-server.service";
import {GameService} from "./services/game.service";
import {ConfigService} from './services/config.service';
import {FileServerService} from "./services/file-server.service";
import {BuzzerProvisioningService} from "./services/buzzer-provisioning.service";
import {IServerExtension} from './extensions/server-extension';
import {BoxSettingsService} from './services/box-settings.service';
import {ModesHelper} from '../shared/shared';
import {LoggerService} from './services/logger.service';

/**
 * Starts the server with the given extensions, see docs/extensions.md. main.ts starts it with the built-in ones; a
 * build with other extensions has a main of its own that calls this.
 */
export function startServer(extensions: IServerExtension[]): void {
    // MODES in buzzerbox.txt, as the box applied it; without it, every mode of the build
    const configuredModes = ModesHelper.parse(BoxSettingsService.get().getAppliedSetting(ModesHelper.KEY));
    // the wireless buzzers belong to the quiz; a box without it doesn't open their socket or look for them on USB
    if (configuredModes != null && !configuredModes.includes(ModesHelper.QUIZ)) {
        LoggerService.log(`The box doesn't run the quiz (${ModesHelper.KEY}=${configuredModes.join(',')}), so the wireless buzzers are off`);
        ConfigService.turnOffWirelessBuzzers();
    }
    const config = ConfigService.get();
    HttpServerService.get().start(config.server.port);
    FileServerService.get().start(config.fileServer.port, config.fileServer.localPath);
    GameService.startGame();
    GameService.get().startExtensions(extensions, configuredModes);
    // looks for wireless buzzers plugged in over USB
    BuzzerProvisioningService.get();
}
