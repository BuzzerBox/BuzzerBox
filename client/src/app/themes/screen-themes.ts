import {CLIENT_EXTENSIONS} from '../extensions/extensions';
import {PALETTES} from './design';

function showTheme(id: 'studio' | 'daylight'): IScreenTheme {
  const {background, surface, text, brand} = PALETTES[id];
  return {id, style: 'show', preview: {background, surface, text, accent: brand}};
}

export type TScreenThemeStyle = 'classic' | 'show';

export interface IScreenTheme {
  // its name and description are the texts "themes.<id>.name" and "themes.<id>.description"
  id: string;
  style: TScreenThemeStyle;
  // the colors of the small preview in the game setup
  preview: {background: string, surface: string, text: string, accent: string};
}

// the core's, then those of the extensions, see IClientExtension.screenThemes
export const SCREEN_THEMES: IScreenTheme[] = [
  showTheme('studio'),
  showTheme('daylight'),
  {
    id: 'classic',
    style: 'classic',
    preview: {background: '#dddddd', surface: '#ffffff', text: '#222222', accent: '#00ffff'}
  },
  ...CLIENT_EXTENSIONS.flatMap(extension => extension.screenThemes ?? [])
];

export const DEFAULT_SCREEN_THEME_ID = 'studio';
