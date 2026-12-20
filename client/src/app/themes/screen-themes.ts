import {PALETTES} from './design';

function showTheme(id: 'studio' | 'daylight', name: string, description: string): IScreenTheme {
  const {background, surface, text, brand} = PALETTES[id];
  return {id, name, description, style: 'show', preview: {background, surface, text, accent: brand}};
}

/**
 * The looks the screens can have; the master chooses one for each game when it sets it up (IGameState.themeId).
 *
 * A theme has one of two styles:
 * - "classic": the look from before themes existed, with light Material cards and no effects
 * - "show": a quiz-show look with team colors, the buzz banner, animations and the podium. Its colors and fonts are
 *   CSS variables (--bb-*), set from its palette in design.ts.
 */
export type TScreenThemeStyle = 'classic' | 'show';

export interface IScreenTheme {
  id: string;
  name: string;
  description: string;
  style: TScreenThemeStyle;
  // the colors of the small preview in the game setup
  preview: {background: string, surface: string, text: string, accent: string};
}

export const SCREEN_THEMES: IScreenTheme[] = [
  showTheme('studio', 'Studio', 'Dunkel wie im Fernsehstudio, mit Teamfarben, Effekten und Siegertreppchen'),
  showTheme('daylight', 'Tageslicht', 'Wie Studio, aber hell, für helle Räume und Beamer'),
  {
    id: 'classic',
    name: 'Klassisch',
    description: 'Das schlichte Aussehen der früheren Versionen, ohne Effekte',
    style: 'classic',
    preview: {background: '#dddddd', surface: '#ffffff', text: '#222222', accent: '#00ffff'}
  }
];

export const DEFAULT_SCREEN_THEME_ID = 'studio';
