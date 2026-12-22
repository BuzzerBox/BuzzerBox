import {Buffer} from 'buffer';
import {BoxSettingsHelper, ModesHelper} from '../../../shared/shared';
import {ANALOG_BUZZERS_SETTING, hasAnalogBuzzers} from '../../../shared/extensions/serial-buzzers/analog-buzzers.setting';
import {ConfigService} from '../../services/config.service';
import {LoggerService} from '../../services/logger.service';
import {IExtensionHost, IServerExtension} from '../server-extension';
import {MicroControllerSerialAdapter} from './micro-controller-serial.adapter';
import {SerialPortService} from './serial-port.service';

/**
 * The box's analog buzzers: wired to its buzzer ports and read by its microcontroller, which locks them in hardware
 * and tells the Pi over the serial port (config.json's "serial"). It sends one byte per event: a buzzer's "byte" from
 * config.json's "buzzers", or "softReleaseByte" for the release button. The server releases the microcontroller's
 * lock whenever the buzzers are released anywhere else. A box with ANALOG_BUZZERS=no in buzzerbox.txt has none, and
 * neither has one that doesn't run the quiz (MODES).
 */
export class SerialBuzzersExtension implements IServerExtension {
    public readonly id = 'serial-buzzers';
    private host: IExtensionHost;
    private disabled: number[] = [];
    private releaseEchoes: number[] = [];

    public start(host: IExtensionHost): void {
        this.host = host;
        BoxSettingsHelper.register(ANALOG_BUZZERS_SETTING);
        if (!host.isModeEnabled(ModesHelper.QUIZ)) {
            LoggerService.log(`The box doesn't run the quiz (${ModesHelper.KEY}), so the analog buzzers are off`);
            return;
        }
        if (!hasAnalogBuzzers(host.getBoxSetting(ANALOG_BUZZERS_SETTING.key))) {
            LoggerService.log('This box has no analog buzzers (ANALOG_BUZZERS=no), only the wireless ones are offered');
            return;
        }
        host.enableBoxBuzzers();
        if (!ConfigService.get().serial.enabled) {
            // e.g. in the test environment, where buzzers come from browser keypresses only
            LoggerService.warn('Serial port is disabled in the config');
            return;
        }
        SerialPortService.get().addOnDataInCallback(this.onDataIn.bind(this));
        SerialPortService.get().onControllerSync(opened => {
            if (opened) {
                this.releaseEchoes = [];
                MicroControllerSerialAdapter.sendSerialCommandEnableAllBuzzers();
            }
            this.disableInputs(this.disabled);
        });
        host.onBuzzerLockoutsChanged(ids => this.updateLockouts(ids));
        host.onLockReleased(origin => {
            // a release on the box is already known to its microcontroller
            if (origin !== this.id) {
                this.releaseController();
            }
        });
    }

    private updateLockouts(ids: string[]): void {
        // The configured byte is written as hex digits (30..39), with zero usually last.
        const config = ConfigService.get();
        const disabled = this.host.getBoxBuzzers()
            .map((buzzer, index) => ids.includes(buzzer.id) ? config.buzzers[index].byte - 30 : -1)
            .filter(id => id >= 0 && id <= 9);
        const reset = this.disabled.some(id => !disabled.includes(id));
        if (reset) {
            MicroControllerSerialAdapter.sendSerialCommandEnableAllBuzzers();
        }
        this.disableInputs(reset ? disabled : disabled.filter(id => !this.disabled.includes(id)));
        this.disabled = disabled;
    }

    private disableInputs(ids: number[]): void {
        for (const id of ids) {
            MicroControllerSerialAdapter.sendSerialCommandDisableBuzzer(id);
        }
    }

    private releaseController(): void {
        // Classic echoes a soft release with the same 'q' as a button press. Consume each echo once,
        // even if a browser buzzer has already won. Expire missing echoes after one heartbeat.
        const now = Date.now();
        this.releaseEchoes = this.releaseEchoes.filter(deadline => deadline > now);
        this.releaseEchoes.push(now + ConfigService.get().serial.heartbeatIntervalInMS);
        MicroControllerSerialAdapter.sendSerialCommandReleaseLock();
    }

    private onDataIn(data: Buffer): void {
        // one chunk of data can hold several bytes, e.g. when two buzzers were pressed right after each other
        for (const byte of data) {
            // like a broken packet, a failing buzzer press must not take the server down
            try {
                this.onByteIn(byte);
            } catch (e) {
                LoggerService.error(`Could not handle serial byte ${byte}`, e);
            }
        }
    }

    private onByteIn(byte: number): void {
        const config = ConfigService.get();
        // the config writes the bytes as their hex digits, e.g. 0x31 as 31
        const input = Number(byte.toString(16).padStart(2, '0'));
        if (input === config.softReleaseByte) {
            this.releaseEchoes = this.releaseEchoes.filter(deadline => deadline > Date.now());
            if (this.releaseEchoes.shift() !== undefined) {
                return;
            }
            this.host.releaseFromBox(this.id);
            return;
        }
        // the box's buzzers are those of the config, in its order
        const index = config.buzzers.findIndex(buzzer => buzzer.byte === input);
        const buzzer = index < 0 ? undefined : this.host.getBoxBuzzers()[index];
        if (buzzer == null) {
            LoggerService.error(`no buzzer for serial byte ${byte}`);
            return;
        }
        if (this.host.pressBuzzer(buzzer.id)) {
            this.releaseController();
        }
    }
}
