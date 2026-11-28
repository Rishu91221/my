/**
 * Turns the site's theme tokens into CSS (blueprint sections 1 and 13). Pure: no React, so it can be tested directly.
 * Only validated values reach the output: hex colors, the font stacks below, and whole-number lengths. Only token names
 * in DEFAULT_PALETTE become CSS variables, so a stored value cannot introduce new variables.
 * Mirrors apps/api/src/cms/theme.rules.ts. The palette below is generated from it. Keep the two in step.
 */

export type ThemeMode = 'light' | 'dark';
export type FontChoice = 'system-sans' | 'system-serif' | 'system-mono' | 'georgia' | 'trebuchet';
export type ThemeTokens = {
  version: 1;
  light: Record<string, string>;
  dark: Record<string, string>;
  fonts?: { body?: FontChoice; heading?: FontChoice };
  radius?: number;
  containerWidth?: number;
};

export const FONT_STACKS: Record<FontChoice, string> = {
  'system-sans': 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  'system-serif': 'ui-serif, Georgia, Cambria, "Times New Roman", serif',
  'system-mono': 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  georgia: 'Georgia, "Times New Roman", serif',
  trebuchet: '"Trebuchet MS", "Lucida Grande", sans-serif',
};

/** Built-in palettes, from globals.css. The editor shows these until a colour is changed. */
export const DEFAULT_PALETTE: Record<ThemeMode, Record<string, string>> = {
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

const HEX = /^#[0-9a-fA-F]{6}$/;
const RADIUS_RANGE = [0, 32] as const;
const CONTAINER_RANGE = [960, 1440] as const;

export function emptyThemeTokens(): ThemeTokens {
  return { version: 1, light: {}, dark: {} };
}

/** "#0b1f3a" becomes "11 31 58", the RGB triplet the variables use. Null for anything that is not a 6-digit hex color. */
export function hexToTriplet(hex: string): string | null {
  if (!HEX.test(hex)) return null;
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

/** Sites saved before theme tokens hold { primaryColor }. That color becomes the brand color in both modes, as before. */
export function themeFromStored(raw: unknown): ThemeTokens {
  if (typeof raw === 'object' && raw !== null) {
    const r = raw as Record<string, unknown>;
    if (r.version === 1 && typeof r.light === 'object' && r.light !== null && typeof r.dark === 'object' && r.dark !== null) {
      return r as unknown as ThemeTokens;
    }
    if (typeof r.primaryColor === 'string') {
      return { version: 1, light: { 'brand-primary': r.primaryColor }, dark: { 'brand-primary': r.primaryColor } };
    }
  }
  return emptyThemeTokens();
}

function colorDeclarations(overrides: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [token, value] of Object.entries(overrides)) {
    const triplet = hexToTriplet(value);
    if (triplet && DEFAULT_PALETTE.light[token] !== undefined) out.push(`--${token}: ${triplet};`);
  }
  return out;
}

/** The brand gradient, rebuilt from the chosen primary and accent colors when either one changes. */
function gradientDeclaration(mode: ThemeMode, overrides: Record<string, string>): string[] {
  const primary = overrides['brand-primary'];
  const accent = overrides['brand-accent'];
  if (!primary && !accent) return [];
  const p = primary && HEX.test(primary) ? primary : DEFAULT_PALETTE[mode]['brand-primary'];
  const a = accent && HEX.test(accent) ? accent : DEFAULT_PALETTE[mode]['brand-accent'];
  return [`--gradient-brand: linear-gradient(120deg, ${p} 0%, ${p} 55%, ${a} 100%);`];
}

function block(selector: string, declarations: string[], indent = ''): string {
  if (declarations.length === 0) return '';
  return `${indent}${selector} {\n${declarations.map((d) => `${indent}  ${d}`).join('\n')}\n${indent}}`;
}

/**
 * The selectors are one step more specific than the rules in globals.css, so the site's theme wins the cascade without
 * !important. Light is the default. Dark applies on an explicit choice or, with no stored choice, when the OS asks for it.
 */
export function themeToCss(theme: ThemeTokens | null | undefined): string {
  if (!theme) return '';
  const light = theme.light ?? {};
  const dark = theme.dark ?? {};
  const lightDecl = [...colorDeclarations(light), ...gradientDeclaration('light', light)];
  const darkDecl = [...colorDeclarations(dark), ...gradientDeclaration('dark', dark)];

  const shared: string[] = [];
  const font = (choice: FontChoice | undefined, variable: string) => {
    const stack = choice ? FONT_STACKS[choice] : undefined;
    if (stack) shared.push(`${variable}: ${stack};`);
  };
  font(theme.fonts?.body, '--font-body');
  font(theme.fonts?.heading, '--font-heading');
  const { radius, containerWidth } = theme;
  if (typeof radius === 'number' && Number.isInteger(radius) && radius >= RADIUS_RANGE[0] && radius <= RADIUS_RANGE[1]) {
    shared.push(`--site-radius: ${radius}px;`);
  }
  if (typeof containerWidth === 'number' && Number.isInteger(containerWidth) && containerWidth >= CONTAINER_RANGE[0] && containerWidth <= CONTAINER_RANGE[1]) {
    shared.push(`--site-container: ${containerWidth}px;`);
  }

  return [
    block('html:root', [...lightDecl, ...shared]),
    block('html:root[data-theme="dark"]', darkDecl),
    darkDecl.length > 0 ? block('@media (prefers-color-scheme: dark)', [block('html:root:not([data-theme="light"])', darkDecl, '  ')]) : '',
  ]
    .filter(Boolean)
    .join('\n');
}
