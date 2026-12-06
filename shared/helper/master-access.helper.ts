/**
 * Who may be the master. With MASTER_PIN in buzzerbox.txt, only a device that knows the PIN can become the master or
 * take over from it; the box's own touch display (localhost) needs none. A device the server accepted gets a master
 * token (IMasterAccessPacket), which lets it back in after a lost connection or a reload without the PIN, until
 * another device becomes the master or the server restarts.
 *
 * Extensions check a token in the server through IExtensionHost.isMasterToken(), or, from a server of their own on the
 * box, through GET VERIFY_PATH on the file server's port with the token in TOKEN_HEADER: 204 if it is the master's,
 * 403 if not. It only answers requests from the box itself (127.0.0.1 or ::1) that no proxy passed on.
 */
export class MasterAccessHelper {
    /**
     * The key in buzzerbox.txt
     */
    public static readonly SETTING_KEY = 'MASTER_PIN';
    /**
     * Its value for no PIN, the default
     */
    public static readonly NO_PIN = 'none';
    public static readonly MIN_PIN_LENGTH = 4;
    public static readonly MAX_PIN_LENGTH = 8;
    public static readonly TOKEN_HEADER = 'X-BuzzerBox-Master-Token';
    public static readonly VERIFY_PATH = '/master/verify';

    private constructor() {
        // hide
    }

    /**
     * A PIN the box takes: 4 to 8 digits
     */
    public static isValidPin(value: string | null | undefined): boolean {
        return value != null && new RegExp(`^[0-9]{${MasterAccessHelper.MIN_PIN_LENGTH},${MasterAccessHelper.MAX_PIN_LENGTH}}$`).test(value);
    }

    /**
     * Whether the setting's value is one the box takes, see BoxSettingsHelper.isValid()
     */
    public static isValidSetting(value: string): boolean {
        return value.toLowerCase() === MasterAccessHelper.NO_PIN || MasterAccessHelper.isValidPin(value);
    }

    /**
     * The PIN of the setting's value, or null for none (also for an invalid value, which the box ignores as well)
     */
    public static getPin(value: string | null | undefined): string | null {
        return MasterAccessHelper.isValidPin(value) ? value : null;
    }
}
