import * as fs from 'fs';
import path from 'path';
import {BoxSettingsHelper} from '../../shared/shared';
import {ConfigService} from './config.service';
import {LoggerService} from './logger.service';

/**
 * The TV's resolution that the mode which is on asks for (IServerExtension.screenMode), for the box's kiosk: it writes
 * it to screenModeFile (/run/buzzerbox-server/screen-mode), which the kiosk reads every two seconds
 * (buzzerbox-kiosk-session) and then sets on the TV instead of SCREEN_MODE. An empty file, or none (the server
 * stopped, or no mode asks), leaves the TV at SCREEN_MODE. Where the file's folder doesn't exist (a computer in
 * development, or a box whose server unit has no RuntimeDirectory yet), nothing is written.
 */
export class ScreenModeService {
    private static instance: ScreenModeService;

    private readonly file = ConfigService.get().screenModeFile;
    // what was written last, so that only changes are written and logged
    private written: string | undefined;

    public static get(): ScreenModeService {
        if (this.instance == null) {
            this.instance = new ScreenModeService();
        }
        return this.instance;
    }

    /**
     * Asks the kiosk for this resolution of the TV, in SCREEN_MODE's format (e.g. "1280x720@60", or "auto"), or for
     * SCREEN_MODE (undefined). A value that SCREEN_MODE wouldn't take is ignored, with a warning.
     */
    public apply(mode: string | undefined): void {
        if (mode != null && !BoxSettingsHelper.isValid('SCREEN_MODE', mode)) {
            LoggerService.warn(`Ignoring the screen mode ${mode}, which isn't one SCREEN_MODE takes`);
            mode = undefined;
        }
        const content = mode?.toLowerCase() ?? '';
        if (!this.file || content === this.written || !fs.existsSync(path.dirname(this.file))) {
            return;
        }
        try {
            // renamed into place, so that the kiosk never reads half a line
            const temporary = `${this.file}.tmp`;
            fs.writeFileSync(temporary, content === '' ? '' : `${content}\n`);
            fs.renameSync(temporary, this.file);
            this.written = content;
            LoggerService.log(content === '' ? 'The TV follows SCREEN_MODE' : `The TV is asked for ${content}`);
        } catch (e) {
            LoggerService.error(`Could not write the screen mode to ${this.file}`, e);
        }
    }
}
