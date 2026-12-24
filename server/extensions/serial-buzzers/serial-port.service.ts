import { SerialPort } from 'serialport';
import {ConfigService} from '../../services/config.service';
import {LoggerService} from '../../services/logger.service';
import {Buffer} from 'buffer';
import {existsSync} from 'fs';
import {Byte} from '../../../shared/objects/byte';
import {ByteHelper} from '../../../shared/helper/byte.helper';


export type SerialPortDataInCallback = (data: Buffer) => void;
export type SerialPortErrorCallback = (error) => void;

/**
 * The port to the box's microcontroller, which reads the analog buzzers. Only the serial buzzers' extension uses it,
 * and only on a box with analog buzzers, so it opens the port when it's first used.
 */
export class SerialPortService {
    private static readonly GPIO_UART_LINK = '/dev/serial0';
    private static readonly PI4_GPIO_UART = '/dev/ttyS0';
    private static instance: SerialPortService;
    private onDataInCallbacks: SerialPortDataInCallback[];
    private onErrorCallbacks: SerialPortErrorCallback[];
    private serialPortConnection: SerialPort;
    private onSync: (opened: boolean) => void;

    private constructor() {
        this.onDataInCallbacks = [];
        this.onErrorCallbacks = [];
        if (!ConfigService.get().serial.enabled) {
            // e.g. in the test environment, where buzzers come from browser keypresses only
            LoggerService.warn('Serial port is disabled in the config');
            return;
        }
        this.serialPortConnection = new SerialPort({
            path: SerialPortService.resolveAddress(ConfigService.get().serial.address),
            baudRate: ConfigService.get().serial.baudRate
        });
        this.serialPortConnection.on('error', this.onError.bind(this));
        this.serialPortConnection.on('open', () => this.onSync?.(true));
        this.serialPortConnection.on('data', this.onDataIn.bind(this))
        // the microcontroller treats every eol byte as a heartbeat and shows a lost connection
        // (the dot on the 7-segment display) when none arrives for 6 s
        setInterval(() => this.sendHeartbeat(), ConfigService.get().serial.heartbeatIntervalInMS);
    }

    /**
     * /dev/serial0 is the link Raspberry Pi OS makes to the GPIO UART, whichever model it is: /dev/ttyS0 on a
     * Raspberry Pi 4 or CM4, the RP1's /dev/ttyAMA0 on a CM5. A system without the link still has the Pi 4's UART.
     */
    private static resolveAddress(address: string): string {
        const fallback = SerialPortService.PI4_GPIO_UART;
        if (address === SerialPortService.GPIO_UART_LINK && !existsSync(address) && existsSync(fallback)) {
            LoggerService.warn(`${address} is missing, using ${fallback}`);
            return fallback;
        }
        return address;
    }

    private sendHeartbeat(): void {
        if (this.serialPortConnection.isOpen) {
            this.write(Buffer.from([ConfigService.get().serial.eol]));
            this.onSync?.(false);
        } else if (!this.serialPortConnection.opening && !this.serialPortConnection.closing) {
            // Retry unplugged ports at the heartbeat rate. Avoid logging a missing port every two seconds.
            this.serialPortConnection.open(() => {});
        }
    }

    public onControllerSync(callback: (opened: boolean) => void): void {
        this.onSync = callback;
    }

    public static get(): SerialPortService {
        if (this.instance == null) {
            this.instance = new SerialPortService();
        }
        return this.instance;
    }

    public addOnDataInCallback(callback: SerialPortDataInCallback): void {
        this.onDataInCallbacks.push(callback);
    }

    public addOnErrorCallback(callback: SerialPortErrorCallback): void {
        this.onErrorCallbacks.push(callback);
    }

    private onDataIn(data: Buffer): void {
        for (const callback of this.onDataInCallbacks) {
            callback(data);
        }
    }

    private onError(error): void {
        LoggerService.error(error);
        for (const callback of this.onErrorCallbacks) {
            callback(error);
        }
    }

    /**
     * Only accepts Bytes
     * @param bytes
     */
    public writeBytes(bytes: Byte[]): void {
        this.write(ByteHelper.bytesToBuffer(bytes));
    }

    public write(buffer: Buffer): void {
        // Never queue stale release/disable commands across a reconnect.
        if (this.serialPortConnection?.isOpen) {
            this.serialPortConnection.write(buffer);
        }
    }

}
