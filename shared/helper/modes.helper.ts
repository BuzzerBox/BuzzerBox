/**
 * The modes a box runs: MODES in buzzerbox.txt, e.g. "buzzer,extension-id". "buzzer" is the quiz with its buzzers;
 * any other entry is the ID of an extension with a mode (IClientExtensionMode). The first one is the mode the box
 * starts in. Without MODES (or on a box whose settings script doesn't know it yet), the box runs every mode its build
 * has, starting with the quiz. See docs/box-settings.md and docs/extensions.md.
 */
export class ModesHelper {
    /** The key in buzzerbox.txt and in the settings the box applied (/etc/buzzerbox/box.conf) */
    public static readonly KEY = 'MODES';
    /** The quiz with its buzzers, which is the core's own mode */
    public static readonly QUIZ = 'buzzer';
    /** The same rule as isValid() of buzzerbox-apply-settings and buzzerbox-settings.sh: IDs separated by commas */
    private static readonly PATTERN = /^[a-z0-9-]+(\s*,\s*[a-z0-9-]+)*$/i;

    private constructor() {
        // hide
    }

    public static isValid(value: string): boolean {
        return ModesHelper.PATTERN.test(value.trim());
    }

    /**
     * The modes of a MODES value, in its order, lower-cased and each once; undefined for a missing, empty or invalid
     * value, which means every mode of the build
     */
    public static parse(value: string | undefined): string[] | undefined {
        if (value == null || !ModesHelper.isValid(value)) {
            return undefined;
        }
        return [...new Set(value.split(',').map(mode => mode.trim().toLowerCase()))];
    }

    /**
     * The modes the box runs, of those the build has (the quiz and the extensions' modes), in the order MODES gives
     * them. Every mode of the build, the quiz first, if MODES doesn't say; the quiz alone if none of them is one the
     * build has.
     */
    public static resolve(configured: string[] | undefined, extensionModes: string[]): string[] {
        const available = [ModesHelper.QUIZ, ...extensionModes.filter(mode => mode !== ModesHelper.QUIZ)];
        if (configured == null) {
            return available;
        }
        const modes = configured.filter(mode => available.includes(mode));
        return modes.length > 0 ? modes : [ModesHelper.QUIZ];
    }
}
