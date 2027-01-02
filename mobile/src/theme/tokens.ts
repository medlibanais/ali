// Design tokens for GROW.
// Raw hex values live ONLY in themes.ts. The `colors` export below is a
// live binding: it always reflects the theme the user has selected, so
// render-time reads (inline styles, props) pick up theme changes as soon
// as components re-render.

import i18n from '../i18n';
export { TYPE, type TxtVariant, type TypeStep } from './type';
import { DEFAULT_THEME_ID, HEAT_COLORS, THEMES, type GlassColors, type ThemeColors } from './themes';

let activeColors: ThemeColors = THEMES[DEFAULT_THEME_ID].colors;

/** Points the live `colors` binding at a new palette. Called by the store. */
export function applyThemeColors(next: ThemeColors): void {
  activeColors = next;
}

/** The palette of the currently selected theme. */
export function getColors(): ThemeColors {
  return activeColors;
}

/**
 * Live view over the active theme palette. Every property read is forwarded
 * to the current theme, so values read during render are always up to date.
 */
export const colors: ThemeColors = new Proxy({} as ThemeColors, {
  get(_target, prop: keyof ThemeColors) {
    return activeColors[prop];
  },
});

/**
 * Wraps a StyleSheet (or any style map) factory so styles are rebuilt from
 * the active theme on every read after a theme change. Use for module-level
 * styles: `const styles = themed(() => StyleSheet.create({ ... }))`.
 */
export function themed<T extends object>(factory: () => T): T {
  let builtFor: ThemeColors | null = null;
  let built: T | null = null;
  return new Proxy({} as T, {
    get(_target, prop: string | symbol) {
      if (built === null || builtFor !== activeColors) {
        built = factory();
        builtFor = activeColors;
      }
      return (built as Record<string | symbol, unknown>)[prop];
    },
    // Spreading or Object.keys() on a themed map (navigator screenOptions,
    // `...styles.x`) must see the real keys, or the values silently vanish.
    ownKeys() {
      if (built === null || builtFor !== activeColors) {
        built = factory();
        builtFor = activeColors;
      }
      return Reflect.ownKeys(built as object);
    },
    getOwnPropertyDescriptor(_target, prop: string | symbol) {
      if (built === null || builtFor !== activeColors) {
        built = factory();
        builtFor = activeColors;
      }
      const value = (built as Record<string | symbol, unknown>)[prop];
      return value === undefined
        ? undefined
        : { value, enumerable: true, configurable: true, writable: false };
    },
  });
}

export type Pillar = 'health' | 'family' | 'work' | 'fun' | 'spirituality';

export const PILLARS: readonly Pillar[] = [
  'health',
  'family',
  'work',
  'fun',
  'spirituality',
] as const;

// Getters so every read returns the label in the current language.
export const PILLAR_LABELS: Readonly<Record<Pillar, string>> = {
  get health() {
    return i18n.t('pillars.health');
  },
  get family() {
    return i18n.t('pillars.family');
  },
  get work() {
    return i18n.t('pillars.work');
  },
  get fun() {
    return i18n.t('pillars.fun');
  },
  get spirituality() {
    return i18n.t('pillars.spirituality');
  },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

// Generous, soft corners: small pieces (tags, checkboxes) stay gently
// rounded, cards and sheets read as pillows rather than boxes.
export const radius = {
  xs: 6,
  sm: 12,
  md: 20,
  lg: 28,
  /** Dashboard (bento) cards. */
  card: 22,
  pill: 999,
} as const;

/** Page layout: space at the screen edges and between dashboard cards. */
export const layout = {
  screen: 16,
  gap: 12,
  /** Smallest allowed touch target. */
  touch: 44,
  /** The floating dock: its height and its distance from the bottom edge. */
  dockHeight: 60,
  dockBottom: 12,
} as const;

export const borderWidth = {
  hairline: 1,
} as const;

// Inter for everything that is read, JetBrains Mono for the small uppercase
// labels of the 'zine' themes. Sizes live in type.ts.
export const fonts = {
  light: 'Inter_300Light',
  body: 'Inter_400Regular',
  bodySemi: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  caption: 'Inter_500Medium',
  heavy: 'Inter_800ExtraBold',
  mono: 'JetBrainsMono_600SemiBold',
} as const;

/** Mixes two token hex colors; t=0 gives `a`, t=1 gives `b`. */
export function mix(a: string, b: string, t: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const out = [0, 1, 2].map((i) =>
    Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t)
      .toString(16)
      .padStart(2, '0'),
  );
  return `#${out.join('')}`;
}

/** A pillar's color for text, thin lines and rings (readable on cards). */
export function pillarInk(pillar: Pillar): string {
  return activeColors.pillarInk?.[pillar] ?? activeColors.pillar[pillar];
}

const heatSteps = () => (isDarkPalette() ? HEAT_COLORS.dark : HEAT_COLORS.light);

/** The heat colors for the active background, cool to hot. */
export function heatScale(): readonly string[] {
  return heatSteps().map(([, color]) => color);
}

/** Heat color for a 0-100 value, blended between its two steps. */
export function heatColor(value: number): string {
  const steps = heatSteps();
  const v = Math.max(0, Math.min(100, value));
  const i = Math.max(1, steps.findIndex(([at]) => v <= at));
  const [[from, a], [to, b]] = [steps[i - 1], steps[i]];
  return mix(a, b, (v - from) / (to - from));
}

/** The glass of the active theme (full CSS colors, rgba allowed), every part
 *  filled in, so components never need their own fallback. */
export function glassColors(): Required<GlassColors> {
  const own = activeColors.glass;
  const dark = isDarkPalette();
  const fill = own?.fill ?? withAlpha(activeColors.card, dark ? 0.72 : 0.86);
  return {
    fill,
    border: own?.border ?? (dark ? activeColors.outline ?? activeColors.line : 'transparent'),
    sheen: own?.sheen ?? withAlpha(dark ? activeColors.ink : activeColors.card, dark ? 0.07 : 0.5),
    hero: own?.hero ?? fill,
    pressed: own?.pressed ?? withAlpha(activeColors.paperAlt, 0.9),
    tooltip: own?.tooltip ?? activeColors.card,
  };
}

/** Accent color for text and thin icons. */
export function accentInk(): string {
  return activeColors.accentText ?? activeColors.accent;
}

/** Gold for text: plain gold disappears on a light background. */
export function goldInk(): string {
  return activeColors.goldText ?? activeColors.gold;
}

/** True when titles use sentence-case Inter instead of condensed capitals. */
export function softType(): boolean {
  return activeColors.type === 'soft';
}

/**
 * Pastel companions of a pillar's ink color (Figma: base for rings and
 * checkboxes, tint for soft fills behind icons and tags).
 */
export function pillarPastels(pillar: Pillar) {
  const ink = pillarInk(pillar);
  return {
    ink,
    base: mix(ink, activeColors.card, 0.38),
    tint: mix(ink, activeColors.card, 0.86),
  };
}

/** True when quest rows should be solid pillar-colored tiles. */
export function blockTiles(): boolean {
  return activeColors.tiles === 'block';
}

/** True when the active palette is a dark theme (light ink on dark paper). */
export function isDarkPalette(): boolean {
  const hex = activeColors.paper;
  const lum =
    0.299 * parseInt(hex.slice(1, 3), 16) +
    0.587 * parseInt(hex.slice(3, 5), 16) +
    0.114 * parseInt(hex.slice(5, 7), 16);
  return lum < 110;
}

/**
 * Soft, diffuse elevation. On dark themes shadows disappear, so surfaces
 * keep a faint outline there instead (see softSurface).
 */
export function softShadow(level: 1 | 2 | 3 = 1) {
  // Figma: soft = y8 blur24 8%, float = y12 blur32 14%, tinted with the warm ink.
  const blur = [0, 16, 24, 32][level];
  return {
    shadowColor: activeColors.ink,
    shadowOpacity: isDarkPalette() ? 0 : [0, 0.06, 0.08, 0.14][level],
    shadowRadius: blur / 2,
    shadowOffset: { width: 0, height: [0, 6, 8, 12][level] },
    elevation: level * 2,
  };
}

/**
 * Card-like surface: borderless with a soft shadow on light themes, a
 * hairline outline on dark ones.
 */
export function softSurface(level: 1 | 2 | 3 = 1) {
  return {
    // Dark themes: a translucent surface so the ambient glow behind the
    // screen seeps through (the frosted Glass panel adds a real blur).
    backgroundColor: isDarkPalette() ? glassColors().fill : activeColors.card,
    borderWidth: isDarkPalette() ? borderWidth.hairline : 0,
    borderColor: isDarkPalette() ? glassColors().border : activeColors.line,
    ...softShadow(level),
    // Android draws elevation as a grey box behind a see-through fill.
    ...(isDarkPalette() ? { elevation: 0 } : null),
  };
}

/**
 * Derives an rgba() string from a token hex color.
 * Lets us tint surfaces with token colors (tags, radar fill) without
 * introducing any new raw hex values outside the theme files.
 */
export function withAlpha(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
