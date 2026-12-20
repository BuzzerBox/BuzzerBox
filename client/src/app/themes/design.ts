import {IDisplayTheme, IScreenDesign, ThemeColor, ThemeImage, THEME_FILE, isSnapshot} from '../../../../shared/interfaces/IScreenDesign';
import {StorageApiHelper} from '../../../../shared/helper/storage-api.helper';
import {ConfigService} from '../services/config.service';

export const PALETTES: Record<IScreenDesign['base'], Record<ThemeColor, string>> = {
  studio: {
    background: '#161a35', surface: '#1f2444', text: '#f4f5fb', brand: '#d32f2f', selected: '#3f6fd8',
    correct: '#2e9e4f', wrong: '#e0442b', gold: '#ffc940', silver: '#c9d1e0', bronze: '#d9925b'
  },
  daylight: {
    background: '#e9ecf5', surface: '#ffffff', text: '#161a35', brand: '#d32f2f', selected: '#3461c9',
    correct: '#23914a', wrong: '#d93a22', gold: '#e3a700', silver: '#9aa3b5', bronze: '#c27a45'
  }
};

function luminance(color: string): number {
  const values = color.slice(1).match(/../g).map(s => parseInt(s, 16) / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}

export function lowContrast(design: IScreenDesign): ThemeColor[] {
  const c = {...PALETTES[design.base], ...design.colors};
  const pairs: ThemeColor[] = ['background', 'surface', 'selected', 'correct', 'wrong'];
  return pairs.filter(key => {
    const a = luminance(c[key]);
    const b = luminance(['background', 'surface'].includes(key) ? c.text : '#ffffff');
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 4.5;
  });
}

/** Missing overrides inherit the original show theme, including its gradients. */
export function variables(base: IScreenDesign['base'], design?: IScreenDesign): Record<string, string> {
  const dark = base === 'studio';
  const override = design?.colors ?? {};
  const {background, ...c} = {...PALETTES[base], ...override};
  const custom = !!(override.surface || override.background || override.text);
  const mix = (a: string, b: string, amount: number) => 'color-mix(in srgb, ' + a + ', ' + b + ' ' + amount + '%)';
  const tint = (amount: number) => mix('transparent', c.text, amount);
  return {
    ...c,
    bg: override.background ?? (dark ? 'radial-gradient(ellipse at 50% 0%, #252b52 0%, #161a35 45%, #0d1024 100%)'
      : 'linear-gradient(180deg, #f5f7fc 0%, #e3e7f2 100%)'),
    'surface-raised': custom ? mix(c.surface, c.text, 8) : dark ? '#2a3058' : '#eef1f8',
    'text-muted': custom ? mix(c.text, c.surface, 30) : dark ? '#a9aed0' : '#5b6183',
    border: custom ? tint(12) : dark ? 'rgba(255,255,255,.08)' : 'rgba(16,19,42,.1)',
    shadow: custom ? mix('transparent', '#000000', luminance(background) < .3 ? 35 : 12)
      : dark ? 'rgba(0,0,0,.35)' : 'rgba(16,19,42,.12)',
    track: custom ? tint(16) : dark ? 'rgba(255,255,255,.1)' : 'rgba(16,19,42,.1)',
    'on-team': '#10132a', 'on-selected': '#fff', glow: '0',
    'brand-light': override.brand ? mix(c.brand, c.text, 22) : dark ? '#ff6659' : '#e04a3f',
    'display-font': (design?.font === 'Roboto' ? '' : 'Rubik, ') + 'Roboto, "Helvetica Neue", sans-serif'
  };
}

// A stylesheet rather than inline defaults lets extension themes override the same variables.
export function installThemeDefaults(): void {
  const style = document.createElement('style');
  style.textContent = Object.keys(PALETTES).map((base: IScreenDesign['base']) =>
    (base === 'studio' ? ':root, ' : '') + '[data-screen-theme="' + base + '"] {' +
    Object.entries(variables(base)).map(([key, value]) => '--bb-' + key + ':' + value + ';').join('') + '}').join('\n');
  document.head.prepend(style);
}

export function imageUrl(display: IDisplayTheme, key: ThemeImage): string | undefined {
  const file = display?.custom?.images?.[key];
  if (!file || !THEME_FILE.test(file) || !isSnapshot(display.custom)) {
    return undefined;
  }
  const ref = display.custom.source;
  if (ref) {
    return ConfigService.getMediaUrl() + '/themes/' + encodeURIComponent(ref.locationId) + '/' + ref.id + '/' + file;
  }
  const root = display.mediaRoot;
  if (typeof root !== 'string' || !root.startsWith('/') || root.split('/').some(s => s && !StorageApiHelper.isValidName(s))) {
    return undefined;
  }
  return ConfigService.getMediaUrl() + StorageApiHelper.encodePath(root) + '/' + file;
}
