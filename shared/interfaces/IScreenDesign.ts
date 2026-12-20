import {StorageApiHelper} from '../helper/storage-api.helper';

/** Allowed overrides only. No user-provided CSS, paths or URLs. */
export const THEME_COLORS = ['background', 'surface', 'text', 'brand', 'selected', 'correct', 'wrong', 'gold', 'silver', 'bronze'] as const;
export type ThemeColor = typeof THEME_COLORS[number];
export const THEME_IMAGES = ['logo', 'background'] as const;
export type ThemeImage = typeof THEME_IMAGES[number];
export type ImageQuality = 'standard' | 'high' | 'original';
export const THEME_IMAGE_BYTES = 16 * 1024 * 1024;
export const THEME_IMAGE_PIXELS = 40_000_000;
export const THEME_ARCHIVE_EXTENSION = '.buzzerbox-theme.tar.gz';
export const THEME_MEDIA_FOLDER = 'buzzerbox-theme-images';

export interface IScreenDesign {
    name: string;
    base: 'studio' | 'daylight';
    title?: string;
    font?: 'Rubik' | 'Roboto';
    corner?: 'column' | 'header' | 'free';
    colors: Partial<Record<ThemeColor, string>>;
    quality: Partial<Record<ThemeImage, ImageQuality>>;
}

export interface IThemeRef {
    locationId: string;
    id: string;
}

/** Images are content-addressed basenames relative to the template or the game's theme media folder. */
export interface IThemeSnapshot {
    design: IScreenDesign;
    images: Partial<Record<ThemeImage, string>>;
    // Only linked games keep this reference. Copied images travel with their game's archive.
    source?: IThemeRef;
}

export interface IThemeTemplate extends IThemeSnapshot {
    source: IThemeRef;
}

export interface IDisplayTheme {
    themeId: string;
    custom?: IThemeSnapshot;
    // Used only on the wire, relative to the media root. Never persisted in a game.
    mediaRoot?: string;
}

export const THEME_FILE = /^[a-f0-9]{64}\.(png|jpeg|webp)$/;
export const THEME_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

export function isScreenDesign(value: unknown): value is IScreenDesign {
    const d = value as IScreenDesign;
    const validText = (s: unknown, length: number) => typeof s === 'string' && !/[\x00-\x1f]/.test(s) && s.length <= length;
    const record = (v: unknown) => v && typeof v === 'object' && !Array.isArray(v);
    return !!d && validText(d.name, 80) && !!d.name.trim() && (d.title === undefined || validText(d.title, 120))
        && ['studio', 'daylight'].includes(d.base) && (d.font === undefined || ['Rubik', 'Roboto'].includes(d.font))
        && (d.corner === undefined || ['column', 'header', 'free'].includes(d.corner))
        && record(d.colors) && record(d.quality)
        && Object.keys(d).every(k => ['name', 'title', 'base', 'font', 'corner', 'colors', 'quality'].includes(k))
        && Object.entries(d.colors).every(([k, v]) => THEME_COLORS.includes(k as ThemeColor) && typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v))
        && Object.entries(d.quality).every(([k, v]) => THEME_IMAGES.includes(k as ThemeImage) && ['standard', 'high', 'original'].includes(v));
}

function isThemeSource(source: IThemeRef): boolean {
    const prefix = StorageApiHelper.USB_LOCATION_ID_PREFIX;
    return !!source && Object.keys(source).every(key => key === 'locationId' || key === 'id')
        && typeof source.id === 'string' && THEME_ID.test(source.id)
        && typeof source.locationId === 'string' && (source.locationId === StorageApiHelper.BOX_LOCATION_ID
            || source.locationId.startsWith(prefix) && StorageApiHelper.isValidName(source.locationId.slice(prefix.length)));
}

export function isSnapshot(value: unknown): value is IThemeSnapshot {
    const snapshot = value as IThemeSnapshot;
    return !!snapshot && isScreenDesign(snapshot.design) && !!snapshot.images && typeof snapshot.images === 'object'
        && !Array.isArray(snapshot.images) && Object.entries(snapshot.images).every(([k, v]) =>
            THEME_IMAGES.includes(k as ThemeImage) && typeof v === 'string' && THEME_FILE.test(v))
        && Object.keys(snapshot).every(key => ['design', 'images', 'source'].includes(key))
        && (snapshot.source === undefined || isThemeSource(snapshot.source));
}
