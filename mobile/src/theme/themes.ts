// Selectable color themes for GROW.
// Raw hex values live ONLY here and are surfaced to the app through
// the live `colors` binding in tokens.ts.

export interface PillarColors {
  health: string;
  family: string;
  work: string;
  fun: string;
  spirituality: string;
}

export interface ThemeColors {
  paper: string;
  paperAlt: string;
  card: string;
  ink: string;
  inkSoft: string;
  inkFaint: string;
  line: string;
  accent: string;
  /** Accent for text, where `accent` is too close to the background. Unset: `accent`. */
  accentText?: string;
  onAccent: string;
  gold: string;
  /** Gold for text. Unset: `gold`. */
  goldText?: string;
  danger: string;
  pillar: PillarColors;
  /** Card outline on dark themes. Falls back to `line` when unset. */
  outline?: string;
  /**
   * 'block' fills quest rows edge to edge with their pillar color
   * (black text on top) instead of a neutral card with a colored tag.
   */
  tiles?: 'card' | 'block';
  /** True drops the blurred color halos behind screen headers. */
  flat?: boolean;
  /**
   * Lighter stand-ins for pillar colors that are too dark to read as text,
   * thin lines or rings on this theme. `pillar` stays the data (fill) color.
   */
  pillarInk?: Partial<PillarColors>;
  /** Frosted panel: fill, border and the light along the top edge. */
  glass?: GlassColors;
  /** Full-screen sunset behind every screen. Unset: soft ambient glows. */
  horizon?: HorizonColors;
  /**
   * 'zine' sets titles in Inter ExtraBold with mono labels. 'soft' sets them
   * in Inter Medium.
   */
  type?: 'zine' | 'soft';
}

/** Full CSS colors (rgba allowed): never pass these to mix() or withAlpha(). */
export interface GlassColors {
  fill: string;
  border: string;
  sheen: string;
  /** Fill of the one leading card on a screen. Falls back to `fill`. */
  hero?: string;
  /** Fill while a card is pressed. Falls back to `fill`. */
  pressed?: string;
  /** The near-black bubble of a tooltip. Falls back to the card color. */
  tooltip?: string;
}

/** Hex colors, painted from the top of the screen to the bottom. */
export interface HorizonColors {
  /** The first row of the sky picture, for a header that sits above it. */
  top: string;
  sky: string;
  haze: string;
  rose: string;
  amber: string;
}

export type ThemeId =
  | 'dusk'
  | 'neon'
  | 'parchment'
  | 'forest'
  | 'ocean'
  | 'sunset'
  | 'rose'
  | 'lavender'
  | 'midnight'
  | 'ember';

export interface AppTheme {
  id: ThemeId;
  name: string;
  dark: boolean;
  colors: ThemeColors;
}

export const THEMES: Record<ThemeId, AppTheme> = {
  dusk: {
    id: 'dusk',
    name: 'Dusk',
    dark: true,
    colors: {
      // "Locked in": near-black blue, a sunset on the horizon and frosted
      // glass panels. Periwinkle is the one action and highlight color; the
      // pillar colors are the data.
      paper: '#07080D',
      paperAlt: '#181B26',
      card: '#11131B',
      ink: '#F4F5FA',
      inkSoft: '#B0B4C3',
      inkFaint: '#959AAA',
      line: '#232633',
      outline: '#2B2F3D',
      accent: '#7C9CFF',
      accentText: '#AEC2FF',
      onAccent: '#07080D',
      gold: '#F2CC8F',
      danger: '#FF8A8A',
      flat: true,
      type: 'soft',
      glass: {
        // Dark and see-through. 0.62 is the lightest fill that keeps small
        // text at 4.5:1 where the sky is brightest.
        fill: 'rgba(14, 15, 28, 0.62)',
        border: 'rgba(255, 255, 255, 0.13)',
        sheen: 'rgba(255, 255, 255, 0.24)',
        hero: 'rgba(14, 15, 28, 0.62)',
        pressed: 'rgba(30, 32, 52, 0.76)',
        tooltip: 'rgba(7, 8, 13, 0.94)',
      },
      horizon: {
        top: '#182149',
        sky: '#2B2F73',
        haze: '#5A3F7D',
        rose: '#C4567A',
        amber: '#F0A35E',
      },
      pillar: {
        health: '#E07A5F',
        family: '#81B29A',
        work: '#3D5A80',
        fun: '#F2CC8F',
        spirituality: '#9D8189',
      },
      pillarInk: {
        health: '#E17F65',
        work: '#86A6D0',
        spirituality: '#BFA3AB',
      },
    },
  },
  neon: {
    id: 'neon',
    name: 'Neon',
    dark: true,
    colors: {
      // "Neon zine": near-black canvas, white hairline cards, acid mint
      // as the one action color, ultraviolet as the second hazard accent,
      // and loud color-block quest tiles. Based on the theverge style in
      // VoltAgent/awesome-design-md.
      // Refined (Nov 2026): three surface steps instead of one flat black,
      // so cards lift off the canvas without loud white outlines; softer
      // greys that still pass WCAG AA; errors read as errors (coral red).
      paper: '#0C0C0E',
      paperAlt: '#1F1F24',
      card: '#16161A',
      ink: '#F5F5F7',
      inkSoft: '#A6A6B0',
      inkFaint: '#93939B',
      line: '#26262C',
      outline: '#2B2B32',
      accent: '#3CFFD0',
      onAccent: '#000000',
      gold: '#FFD23C',
      danger: '#FF6B7A',
      tiles: 'block',
      flat: true,
      pillar: {
        health: '#FF8AB5',
        family: '#FFD23C',
        work: '#7AA5FF',
        fun: '#FF9B3C',
        spirituality: '#3CFFD0',
      },
    },
  },
  parchment: {
    id: 'parchment',
    name: 'Parchment',
    dark: false,
    colors: {
      // "Fluid look" palette from the Figma style sheet: warm cream
      // canvas, white cards, pastel-friendly pillar inks.
      paper: '#F6F1EA',
      paperAlt: '#EFE7DC',
      card: '#FFFFFF',
      ink: '#2A2622',
      inkSoft: '#6D655B',
      inkFaint: '#6B655D',
      line: '#E8E0D4',
      accent: '#2F7A62',
      accentText: '#2C725C',
      onAccent: '#FFFFFF',
      gold: '#E2A93B',
      goldText: '#826122',
      danger: '#B04234',
      pillar: {
        health: '#C4593A',
        family: '#A8780F',
        work: '#3A78AE',
        fun: '#3F8A3A',
        spirituality: '#6A50B8',
      },
      pillarInk: {
        health: '#A64B31',
        family: '#865F0C',
        work: '#336A9A',
        fun: '#357330',
      },
    },
  },
  forest: {
    id: 'forest',
    name: 'Forest',
    dark: true,
    colors: {
      // Deep pine canvas with a fresh leaf-green action color.
      paper: '#0E1612',
      paperAlt: '#18231C',
      card: '#142019',
      ink: '#E8F0E6',
      inkSoft: '#A3B5A4',
      inkFaint: '#8A9B8E',
      line: '#223128',
      outline: '#2A3B30',
      accent: '#7FD69A',
      onAccent: '#08130C',
      gold: '#E6C35C',
      danger: '#F08070',
      pillar: {
        health: '#F29A82',
        family: '#E6C35C',
        work: '#8DB8E8',
        fun: '#B9DC7A',
        spirituality: '#7FD69A',
      },
    },
  },
  ocean: {
    id: 'ocean',
    name: 'Ocean',
    dark: true,
    colors: {
      // Deep navy water with a bright lagoon-blue action color.
      paper: '#0A1420',
      paperAlt: '#182A3D',
      card: '#112031',
      ink: '#E6F0F7',
      inkSoft: '#9FB4C5',
      inkFaint: '#8097AB',
      line: '#1E3043',
      outline: '#26394F',
      accent: '#5CC8F0',
      onAccent: '#04121C',
      gold: '#F2C66D',
      danger: '#FF7E79',
      pillar: {
        health: '#FF9A8B',
        family: '#F2C66D',
        work: '#7FA8FF',
        fun: '#8EE3C0',
        spirituality: '#5CC8F0',
      },
    },
  },
  sunset: {
    id: 'sunset',
    name: 'Sunset',
    dark: false,
    colors: {
      paper: '#FAF0E6',
      paperAlt: '#F2E2D0',
      card: '#FEF9F3',
      ink: '#2B1C11',
      inkSoft: '#775F4B',
      inkFaint: '#736352',
      line: '#EAD3BD',
      accent: '#A84A1C',
      onAccent: '#FAF0E6',
      gold: '#C2922E',
      goldText: '#80601E',
      danger: '#9E3B2E',
      pillar: {
        health: '#B4552D',
        family: '#C2922E',
        work: '#4F6378',
        fun: '#8A7A2E',
        spirituality: '#A84A1C',
      },
      pillarInk: {
        health: '#A24C28',
        family: '#80601E',
        fun: '#736526',
      },
    },
  },
  rose: {
    id: 'rose',
    name: 'Rose',
    dark: false,
    colors: {
      paper: '#FAF0F1',
      paperAlt: '#F2E0E2',
      card: '#FEF9FA',
      ink: '#29161B',
      inkSoft: '#73545D',
      inkFaint: '#736066',
      line: '#EBD2D7',
      accent: '#8E3449',
      onAccent: '#FAF0F1',
      gold: '#BC892F',
      goldText: '#825F20',
      danger: '#A63D2F',
      pillar: {
        health: '#BF5036',
        family: '#BC892F',
        work: '#4A5D80',
        fun: '#7C8440',
        spirituality: '#8E3449',
      },
      pillarInk: {
        health: '#A84630',
        family: '#825F20',
        fun: '#636933',
      },
    },
  },
  lavender: {
    id: 'lavender',
    name: 'Lavender',
    dark: false,
    colors: {
      paper: '#F2EFF7',
      paperAlt: '#E6E0F0',
      card: '#FBFAFD',
      ink: '#1D172F',
      inkSoft: '#5C526E',
      inkFaint: '#686076',
      line: '#DAD1E7',
      accent: '#563B8C',
      onAccent: '#F2EFF7',
      gold: '#BB8B2D',
      goldText: '#7E5E1E',
      danger: '#AB4133',
      pillar: {
        health: '#B75B33',
        family: '#BB8B2D',
        work: '#3E5D8E',
        fun: '#738937',
        spirituality: '#563B8C',
      },
      pillarInk: {
        health: '#9C4E2C',
        family: '#7E5E1E',
        fun: '#596A2B',
      },
    },
  },
  midnight: {
    id: 'midnight',
    name: 'Midnight',
    dark: true,
    colors: {
      paper: '#131519',
      paperAlt: '#1B1E25',
      card: '#1D2028',
      ink: '#ECE7DC',
      inkSoft: '#A8A296',
      inkFaint: '#918D85',
      line: '#2C303B',
      accent: '#4C9A6C',
      accentText: '#5DA47A',
      onAccent: '#0E120E',
      gold: '#D8A945',
      danger: '#D77F6C',
      pillar: {
        health: '#D0754A',
        family: '#D8A945',
        work: '#6C93BE',
        fun: '#94AA5D',
        spirituality: '#4C9A6C',
      },
      pillarInk: {
        spirituality: '#509C6F',
      },
    },
  },
  ember: {
    id: 'ember',
    name: 'Ember',
    dark: true,
    colors: {
      paper: '#171211',
      paperAlt: '#201815',
      card: '#231A17',
      ink: '#F0E5DC',
      inkSoft: '#B0998C',
      inkFaint: '#9A8981',
      line: '#352722',
      accent: '#CD763D',
      accentText: '#D07E48',
      onAccent: '#1F130C',
      gold: '#DBA84A',
      danger: '#D57B65',
      pillar: {
        health: '#D07045',
        family: '#DBA84A',
        work: '#7C97B8',
        fun: '#A0A85C',
        spirituality: '#CD763D',
      },
      pillarInk: {
        health: '#D17349',
      },
    },
  },
};

export const THEME_LIST: readonly AppTheme[] = [
  THEMES.dusk,
  THEMES.neon,
  THEMES.midnight,
  THEMES.forest,
  THEMES.ocean,
  THEMES.parchment,
  THEMES.sunset,
  THEMES.rose,
  THEMES.lavender,
  THEMES.ember,
];

export const DEFAULT_THEME_ID: ThemeId = 'dusk';

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && value in THEMES;
}

/**
 * Traffic-light colors for risk readouts (streak outlook gauge). Fixed
 * across themes so red/yellow/green keep their meaning; one set per
 * background brightness so each passes contrast as text on its card.
 */
export const RISK_COLORS = {
  dark: { high: '#FF6B6B', moderate: '#FFD166', onTrack: '#3DDC84' },
  light: { high: '#C62828', moderate: '#975A16', onTrack: '#2E7D32' },
} as const;

/**
 * Heat scale for intensity (balance map, XP bars), cool to hot. Fixed across
 * themes so "hotter" always looks the same; one set per background
 * brightness so each step stands out from its card. Each step is [value,
 * color]: most scores lie between 40 and 90, so the steps are close there.
 */
export const HEAT_COLORS: Readonly<Record<'dark' | 'light', readonly (readonly [number, string])[]>> = {
  dark: [[0, '#6F5BD6'], [40, '#C04FC4'], [55, '#FFB454'], [70, '#FF8442'], [85, '#FF3F6E'], [100, '#FF2E63']],
  light: [[0, '#5B47C2'], [40, '#A637A8'], [55, '#C0820E'], [70, '#D2590F'], [85, '#D61F55'], [100, '#BE1049']],
};
