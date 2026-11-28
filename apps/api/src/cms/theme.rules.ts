/**
 * Site theme tokens (blueprint sections 1 and 13: brand and design system, CMS control of the look).
 * Pure rules: no I/O, no framework imports, so they run in the API and in plain Node tests.
 *
 * The API is the authority. A theme is saved only when every colour is a six-digit hex value, every font is on the
 * allowlist, and every text colour reaches WCAG AA contrast (4.5:1, blueprint section 30) against the surfaces it sits
 * on, in both light and dark mode. The web app writes CSS only from values that passed these checks.
 */

export const THEME_VERSION = 1;

export const COLOR_TOKENS = [
  'bg-base',
  'bg-surface',
  'bg-elevated',
  'bg-sunken',
  'border-subtle',
  'border-strong',
  'border-focus',
  'text-primary',
  'text-secondary',
  'text-muted',
  'text-inverse',
  'text-on-brand',
  'text-link',
  'brand-primary',
  'brand-accent',
  'brand-success',
  'brand-warning',
  'brand-danger',
  'brand-info',
  'brand-accent-fill',
  'brand-success-fill',
  'brand-warning-fill',
  'brand-danger-fill',
  'brand-info-fill',
] as const;
export type ColorToken = (typeof COLOR_TOKENS)[number];

export const THEME_MODES = ['light', 'dark'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

/** Font choices are system stacks or fonts every browser already has, so no external font request is needed. */
export const FONT_CHOICES = ['system-sans', 'system-serif', 'system-mono', 'georgia', 'trebuchet'] as const;
export type FontChoice = (typeof FONT_CHOICES)[number];

export const RADIUS_MIN = 0;
export const RADIUS_MAX = 32;
export const CONTAINER_MIN = 960;
export const CONTAINER_MAX = 1440;
export const MIN_TEXT_CONTRAST = 4.5;

export type Palette = Record<ColorToken, string>;
export type PaletteOverrides = Partial<Record<ColorToken, string>>;

/** Built-in palettes, copied from globals.css. An empty theme therefore changes nothing on the site. */
export const DEFAULT_PALETTE: Record<ThemeMode, Palette> = {
  light: {
    'bg-base': '#f5f6fa',
    'bg-surface': '#eef0f6',
    'bg-elevated': '#ffffff',
    'bg-sunken': '#ebedf3',
    'border-subtle': '#d7dce6',
    'border-strong': '#bec6d7',
    'border-focus': '#6366f1',
    'text-primary': '#111827',
    'text-secondary': '#4b5563',
    'text-muted': '#5f6675',
    'text-inverse': '#ffffff',
    'text-on-brand': '#ffffff',
    'text-link': '#4f46e5',
    'brand-primary': '#4f46e5',
    'brand-accent': '#0e7490',
    'brand-success': '#047857',
    'brand-warning': '#92400e',
    'brand-danger': '#b91c1c',
    'brand-info': '#1d4ed8',
    'brand-accent-fill': '#0e7490',
    'brand-success-fill': '#047857',
    'brand-warning-fill': '#92400e',
    'brand-danger-fill': '#b91c1c',
    'brand-info-fill': '#1d4ed8',
  },
  dark: {
    'bg-base': '#080b14',
    'bg-surface': '#0e1220',
    'bg-elevated': '#141a2d',
    'bg-sunken': '#05070e',
    'border-subtle': '#26304b',
    'border-strong': '#374464',
    'border-focus': '#818cf8',
    'text-primary': '#f1f5f9',
    'text-secondary': '#b8c2d2',
    'text-muted': '#7e89a0',
    'text-inverse': '#080b14',
    'text-on-brand': '#ffffff',
    'text-link': '#818cf8',
    'brand-primary': '#7c3aed',
    'brand-accent': '#22d3ee',
    'brand-success': '#34d399',
    'brand-warning': '#fbbf24',
    'brand-danger': '#f87171',
    'brand-info': '#60a5fa',
    'brand-accent-fill': '#0e7490',
    'brand-success-fill': '#047857',
    'brand-warning-fill': '#92400e',
    'brand-danger-fill': '#b91c1c',
    'brand-info-fill': '#1d4ed8',
  },
};

/** Each text colour must read clearly on every surface listed against it. */
export const CONTRAST_PAIRS: { text: ColorToken; on: ColorToken[] }[] = [
  { text: 'text-primary', on: ['bg-base', 'bg-surface', 'bg-elevated'] },
  { text: 'text-secondary', on: ['bg-base', 'bg-surface', 'bg-elevated'] },
  { text: 'text-muted', on: ['bg-base', 'bg-surface', 'bg-elevated'] },
  { text: 'text-link', on: ['bg-base', 'bg-surface'] },
  { text: 'text-on-brand', on: ['brand-primary'] },
];

export type ThemeTokens = {
  version: 1;
  light: PaletteOverrides;
  dark: PaletteOverrides;
  fonts?: { body?: FontChoice; heading?: FontChoice };
  radius?: number;
  containerWidth?: number;
};

export type ThemeResult = { ok: true; value: ThemeTokens } | { ok: false; problems: string[] };

type Obj = Record<string, unknown>;
const HEX = /^#[0-9a-fA-F]{6}$/;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

export function emptyTheme(): ThemeTokens {
  return { version: THEME_VERSION, light: {}, dark: {} };
}

/** Returns the colour in lower case, or null when it is not a six-digit hex value. */
export function normaliseHex(value: string): string | null {
  return HEX.test(value) ? value.toLowerCase() : null;
}

/** WCAG relative luminance of a #rrggbb colour. */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number): number => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

/** WCAG contrast ratio between two #rrggbb colours, from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** The palette a mode will actually show: built-in colours with the overrides applied. */
export function effectivePalette(mode: ThemeMode, overrides: PaletteOverrides): Palette {
  return { ...DEFAULT_PALETTE[mode], ...overrides };
}

/** Problems with the text-on-surface pairs for one mode. Empty when every pair passes. */
export function contrastProblems(mode: ThemeMode, overrides: PaletteOverrides): string[] {
  const palette = effectivePalette(mode, overrides);
  const label = mode === 'light' ? 'Light mode' : 'Dark mode';
  const problems: string[] = [];
  for (const pair of CONTRAST_PAIRS) {
    for (const surface of pair.on) {
      const ratio = contrastRatio(palette[pair.text], palette[surface]);
      if (ratio < MIN_TEXT_CONTRAST) {
        problems.push(
          `${label}: ${pair.text} on ${surface} is ${ratio.toFixed(2)}:1, it needs at least ${MIN_TEXT_CONTRAST}:1`,
        );
      }
    }
  }
  return problems;
}

function readPalette(raw: unknown, mode: ThemeMode, problems: string[]): PaletteOverrides {
  const out: PaletteOverrides = {};
  if (raw === undefined) return out;
  if (!isObj(raw)) {
    problems.push(`${mode} colors must be an object`);
    return out;
  }
  for (const [key, value] of Object.entries(raw)) {
    if (!(COLOR_TOKENS as readonly string[]).includes(key)) {
      problems.push(`"${key.slice(0, 40)}" is not a theme color`);
      continue;
    }
    const hex = typeof value === 'string' ? normaliseHex(value) : null;
    if (!hex) {
      problems.push(`${mode} ${key} must be a hex color such as #0b1f3a`);
      continue;
    }
    out[key as ColorToken] = hex;
  }
  return out;
}

function readFont(raw: unknown, field: string, problems: string[]): FontChoice | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw === 'string' && (FONT_CHOICES as readonly string[]).includes(raw)) return raw as FontChoice;
  problems.push(`${field} must be one of: ${FONT_CHOICES.join(', ')}`);
  return undefined;
}

function readWhole(raw: unknown, field: string, min: number, max: number, problems: string[]): number | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < min || raw > max) {
    problems.push(`${field} must be a whole number from ${min} to ${max}`);
    return undefined;
  }
  return raw;
}

/** Checks a theme from the admin screen or the database. Returns the normalised value when it is valid. */
export function validateTheme(input: unknown): ThemeResult {
  if (!isObj(input)) return { ok: false, problems: ['The theme must be an object'] };
  const problems: string[] = [];
  if (input.version !== THEME_VERSION) problems.push(`The theme version must be ${THEME_VERSION}`);

  const light = readPalette(input.light, 'light', problems);
  const dark = readPalette(input.dark, 'dark', problems);

  let fonts: ThemeTokens['fonts'];
  if (input.fonts !== undefined) {
    if (!isObj(input.fonts)) {
      problems.push('Fonts must be an object with body and heading');
    } else {
      fonts = {};
      const body = readFont(input.fonts.body, 'Body font', problems);
      const heading = readFont(input.fonts.heading, 'Heading font', problems);
      if (body) fonts.body = body;
      if (heading) fonts.heading = heading;
    }
  }

  const radius = readWhole(input.radius, 'Corner radius', RADIUS_MIN, RADIUS_MAX, problems);
  const containerWidth = readWhole(input.containerWidth, 'Container width', CONTAINER_MIN, CONTAINER_MAX, problems);

  // Contrast is only meaningful once every colour is a valid hex value.
  if (problems.length === 0) {
    for (const mode of THEME_MODES) {
      problems.push(...contrastProblems(mode, mode === 'light' ? light : dark));
    }
  }
  if (problems.length > 0) return { ok: false, problems };

  const value: ThemeTokens = { version: THEME_VERSION, light, dark };
  if (fonts) value.fonts = fonts;
  if (radius !== undefined) value.radius = radius;
  if (containerWidth !== undefined) value.containerWidth = containerWidth;
  return { ok: true, value };
}

/**
 * Sites saved before tokens existed hold { primaryColor }. That colour becomes the brand colour in both modes,
 * which is what the old code did (it set the colour on the root element, so it applied to both modes).
 */
export function migrateTheme(raw: unknown): unknown {
  if (!isObj(raw)) return raw;
  if (raw.version === THEME_VERSION) return raw;
  if (typeof raw.primaryColor === 'string') {
    return {
      version: THEME_VERSION,
      light: { 'brand-primary': raw.primaryColor },
      dark: { 'brand-primary': raw.primaryColor },
    };
  }
  return raw;
}
