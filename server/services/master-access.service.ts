import crypto from 'crypto';
import {IncomingMessage} from 'http';
import {MasterAccessHelper, TMasterPinRefusal} from '../../shared/shared';
import {BoxSettingsService} from './box-settings.service';
import {LoggerService} from './logger.service';

export interface IMasterAccessResult {
    isAllowed: boolean;
    // why not
    refusal?: TMasterPinRefusal;
    retryAfterSeconds?: number;
}

/**
 * Who may be the master, see MasterAccessHelper. The PIN is MASTER_PIN of buzzerbox.txt as it was when the server
 * started; without one, any device may. Either way, the master gets a token that lets it back in, and that
 * extensions can check.
 *
 * Wrong PINs are counted per address: after MAX_ATTEMPTS of them, the address has to wait LOCK_IN_MS, twice as long
 * after each further lock, up to MAX_LOCK_IN_MS. A right PIN forgets its wrong ones.
 */
export class MasterAccessService {
    private static instance: MasterAccessService;
    private static readonly MAX_ATTEMPTS = 5;
    private static readonly LOCK_IN_MS = 60 * 1000;
    private static readonly MAX_LOCK_IN_MS = 30 * 60 * 1000;
    // so that a flood of addresses can't fill the memory
    private static readonly MAX_TRACKED_ADDRESSES = 1000;

    private readonly pin: string | null;
    // the token of the current or last master, see IMasterAccessPacket
    private token: string | null = null;
    private readonly attempts = new Map<string, {failures: number, locks: number, lockedUntil: number}>();

    private constructor() {
        const value = BoxSettingsService.get().getStartupSetting(MasterAccessHelper.SETTING_KEY);
        this.pin = MasterAccessHelper.getPin(value);
        if (value != null && this.pin == null && value.toLowerCase() !== MasterAccessHelper.NO_PIN) {
            LoggerService.warn(`Ignoring the invalid ${MasterAccessHelper.SETTING_KEY}, the master needs no PIN`);
        }
        LoggerService.log(this.pin != null ? 'The master needs the master PIN' : 'The master needs no PIN');
    }

    public static get(): MasterAccessService {
        if (this.instance == null) {
            this.instance = new MasterAccessService();
        }
        return this.instance;
    }

    /**
     * Whether the request comes from the box itself (its touch display or the TV's kiosk), not over the network. A
     * proxy on the box would make every request look local, so a forwarded one doesn't count.
     */
    public static isFromBoxItself(request: IncomingMessage): boolean {
        const address = request.socket?.remoteAddress ?? '';
        const isLoopback = address === '::1' || /^(::ffff:)?127\./.test(address);
        const isForwarded = ['x-forwarded-for', 'x-real-ip', 'forwarded'].some(header => request.headers[header] != null);
        return isLoopback && !isForwarded;
    }

    public isPinRequired(): boolean {
        return this.pin != null;
    }

    /**
     * Whether a device may become the master or take over
     * @param address the device's address, to count its wrong PINs
     * @param isFromBoxItself the box's own touch display needs no PIN
     * @param pin what the user entered, if anything
     * @param token from an earlier IMasterAccessPacket, if any
     */
    public check(address: string, isFromBoxItself: boolean, pin: unknown, token: unknown): IMasterAccessResult {
        if (this.pin == null || isFromBoxItself || this.isMasterToken(token)) {
            return {isAllowed: true};
        }
        if (typeof pin !== 'string' || pin === '') {
            return {isAllowed: false, refusal: 'required'};
        }
        const now = Date.now();
        const attempts = this.attempts.get(address);
        if (attempts != null && attempts.lockedUntil > now) {
            return {isAllowed: false, refusal: 'tooManyAttempts', retryAfterSeconds: Math.ceil((attempts.lockedUntil - now) / 1000)};
        }
        if (MasterAccessService.equals(pin, this.pin)) {
            this.attempts.delete(address);
            return {isAllowed: true};
        }
        return this.countFailure(address, now);
    }

    private countFailure(address: string, now: number): IMasterAccessResult {
        if (!this.attempts.has(address) && this.attempts.size >= MasterAccessService.MAX_TRACKED_ADDRESSES) {
            // the oldest one; Maps keep their order
            this.attempts.delete(this.attempts.keys().next().value);
        }
        const attempts = this.attempts.get(address) ?? {failures: 0, locks: 0, lockedUntil: 0};
        attempts.failures++;
        this.attempts.set(address, attempts);
        LoggerService.warn(`Wrong master PIN from ${address}`);
        if (attempts.failures < MasterAccessService.MAX_ATTEMPTS) {
            return {isAllowed: false, refusal: 'wrong'};
        }
        const lockInMs = Math.min(MasterAccessService.LOCK_IN_MS * 2 ** attempts.locks, MasterAccessService.MAX_LOCK_IN_MS);
        attempts.failures = 0;
        attempts.locks++;
        attempts.lockedUntil = now + lockInMs;
        return {isAllowed: false, refusal: 'tooManyAttempts', retryAfterSeconds: Math.ceil(lockInMs / 1000)};
    }

    /**
     * The token for a device that just became the master. One that came with the valid token keeps it; any other gets a
     * new one, which ends the old one.
     */
    public issueToken(presented: unknown): string {
        if (!this.isMasterToken(presented)) {
            this.token = crypto.randomBytes(32).toString('hex');
        }
        return this.token;
    }

    /**
     * Whether it's the token of the current master (or the last one, while none is connected), see IExtensionHost
     */
    public isMasterToken(token: unknown): boolean {
        return this.token != null && typeof token === 'string' && MasterAccessService.equals(token, this.token);
    }

    private static equals(a: string, b: string): boolean {
        const bufferA = Buffer.from(a);
        const bufferB = Buffer.from(b);
        return bufferA.length === bufferB.length && crypto.timingSafeEqual(bufferA, bufferB);
    }
}
