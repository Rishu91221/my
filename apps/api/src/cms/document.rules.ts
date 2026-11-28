/**
 * CMS documents: pages and site settings (blueprint section 13). Pure rules: no I/O, no framework imports.
 *
 * A page is a title, a description and an ordered list of sections. A section is either a fixed kind (hero, cards,
 * faq, cta) with its own fields, or a free-form "blocks" section that holds any mix of block kinds. The site document
 * holds the name, navigation, footer and theme. Nothing accepts raw HTML: every value is plain text, or a link or
 * image address that passes the checks below.
 */

import { validateTheme, migrateTheme, emptyTheme } from './theme.rules';
import { validateCopy } from './copy.rules';

export const DOCUMENT_VERSION = 1;
export type DocumentKind = 'page' | 'site';
export const SECTION_KINDS = ['hero', 'cards', 'faq', 'cta', 'blocks'] as const;
export const BLOCK_KINDS = ['heading', 'paragraph', 'list', 'image', 'button', 'quote', 'divider'] as const;
export const MAX_SECTIONS = 60;
export const MAX_BLOCKS = 60;
export const MAX_ITEMS = 50;
export const MAX_NAV = 20;
export const MAX_TITLE = 160;
export const MAX_SHORT = 300;
export const MAX_LABEL = 80;
export const MAX_TEXT = 4000;
const MAX_URL = 500;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

type Obj = Record<string, unknown>;
export type Result = { ok: true; value: Obj } | { ok: false; problems: string[] };

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const present = <T>(x: T | null | undefined): x is T => x !== null && x !== undefined;

/** A URL slug: lowercase letters and numbers, single hyphens between them, 80 characters at most. */
export function validateSlug(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  return s.length <= 80 && SLUG_PATTERN.test(s) ? s : null;
}

/** Links: a path on this site, an https address, a mailto address, or an anchor. Never javascript:, never protocol-relative. */
export function isSafeHref(href: string): boolean {
  if (href.length > MAX_URL || href.includes('\\') || CONTROL.test(href) || href.startsWith('//')) return false;
  if (href.startsWith('/') || href.startsWith('#')) return true;
  return /^https:\/\/\S+$/i.test(href) || /^mailto:[^\s@]+@[^\s@]+$/i.test(href);
}

/** Images: a path on this site or an https address. Plain http is refused, so pages never load mixed content. */
export function isSafeImage(src: string): boolean {
  if (src.length > MAX_URL || src.includes('\\') || CONTROL.test(src) || src.startsWith('//')) return false;
  if (src.startsWith('/')) return true;
  return /^https:\/\/\S+$/i.test(src);
}

function text(value: unknown, field: string, max: number, problems: string[], optional = false): string | undefined {
  if (value === undefined || value === null) {
    if (!optional) problems.push(`${field} is required`);
    return undefined;
  }
  if (typeof value !== 'string') {
    problems.push(`${field} must be text`);
    return undefined;
  }
  const t = value.trim();
  if (t === '') {
    if (!optional) problems.push(`${field} is required`);
    return undefined;
  }
  if (t.length > max) {
    problems.push(`${field} must be ${max} characters or fewer`);
    return undefined;
  }
  if (CONTROL.test(t)) {
    problems.push(`${field} contains characters that are not allowed`);
    return undefined;
  }
  return t;
}

function link(value: unknown, field: string, problems: string[], optional = false): string | undefined {
  const t = text(value, field, MAX_URL, problems, optional);
  if (t === undefined) return undefined;
  if (!isSafeHref(t)) {
    problems.push(`${field} must be a path on this site (starting with /), an https address, or a mailto address`);
    return undefined;
  }
  return t;
}

function button(value: unknown, field: string, problems: string[]): Obj | undefined {
  if (!isObj(value)) {
    problems.push(`${field} must be an object with a label and a link`);
    return undefined;
  }
  const label = text(value.label, `${field} label`, MAX_LABEL, problems);
  const url = link(value.href, `${field} link`, problems);
  return label && url ? { label, href: url } : undefined;
}

function optionalButton(value: unknown, field: string, problems: string[]): Obj | undefined {
  if (value === undefined || value === null) return undefined;
  return button(value, field, problems);
}

function image(value: unknown, field: string, problems: string[]): Obj | undefined {
  if (!isObj(value)) {
    problems.push(`${field} must be an object with a source and alt text`);
    return undefined;
  }
  const src = text(value.src, `${field} source`, MAX_URL, problems);
  if (src !== undefined && !isSafeImage(src)) {
    problems.push(`${field} source must start with / or https://`);
    return undefined;
  }
  const alt = text(value.alt, `${field} alt text`, MAX_SHORT, problems);
  const caption = text(value.caption, `${field} caption`, MAX_SHORT, problems, true);
  return src && alt ? { src, alt, caption } : undefined;
}

function array(value: unknown, field: string, min: number, max: number, problems: string[]): unknown[] {
  if (!Array.isArray(value)) {
    problems.push(`${field} must be a list`);
    return [];
  }
  if (value.length < min) problems.push(`${field} needs at least ${min} ${min === 1 ? 'entry' : 'entries'}`);
  if (value.length > max) problems.push(`${field} can have at most ${max} entries`);
  return value;
}

function block(value: unknown, field: string, problems: string[]): Obj | undefined {
  if (!isObj(value)) {
    problems.push(`${field} must be an object`);
    return undefined;
  }
  switch (value.kind) {
    case 'heading': {
      if (value.level !== 2 && value.level !== 3) problems.push(`${field} level must be 2 or 3`);
      const t = text(value.text, `${field} text`, MAX_TITLE, problems);
      return t === undefined ? undefined : { kind: 'heading', level: value.level, text: t };
    }
    case 'paragraph': {
      const t = text(value.text, `${field} text`, MAX_TEXT, problems);
      return t === undefined ? undefined : { kind: 'paragraph', text: t };
    }
    case 'list': {
      const items = array(value.items, `${field} items`, 1, MAX_ITEMS, problems)
        .map((it, i) => text(it, `${field} item ${i + 1}`, MAX_SHORT, problems))
        .filter(present);
      return { kind: 'list', ordered: value.ordered === true, items };
    }
    case 'image': {
      const img = image(value, field, problems);
      return img ? { kind: 'image', ...img } : undefined;
    }
    case 'button': {
      const b = button(value, field, problems);
      return b ? { kind: 'button', ...b } : undefined;
    }
    case 'quote': {
      const t = text(value.text, `${field} text`, MAX_SHORT, problems);
      const cite = text(value.cite, `${field} source`, MAX_LABEL, problems, true);
      return t === undefined ? undefined : { kind: 'quote', text: t, cite };
    }
    case 'divider':
      return { kind: 'divider' };
    default:
      problems.push(`${field} is not a known block kind`);
      return undefined;
  }
}

function section(value: unknown, label: string, seen: Set<string>, problems: string[]): Obj | undefined {
  if (!isObj(value)) {
    problems.push(`${label} must be an object`);
    return undefined;
  }
  const id = typeof value.id === 'string' ? value.id : '';
  if (!ID_PATTERN.test(id)) problems.push(`${label} needs an id of lowercase letters, numbers and hyphens`);
  else if (seen.has(id)) problems.push(`${label} id "${id}" is used more than once`);
  else seen.add(id);

  const name = `${label} (${String(value.kind)})`;
  switch (value.kind) {
    case 'hero': {
      const heading = text(value.heading, `${name} heading`, MAX_TITLE, problems);
      const subheading = text(value.subheading, `${name} subheading`, MAX_SHORT, problems, true);
      const cta = optionalButton(value.cta, `${name} button`, problems);
      return heading === undefined ? undefined : { id, kind: 'hero', heading, subheading, cta };
    }
    case 'cards': {
      const heading = text(value.heading, `${name} heading`, MAX_TITLE, problems, true);
      const items = array(value.items, `${name} items`, 1, MAX_ITEMS, problems).map((it, i) => {
        if (!isObj(it)) {
          problems.push(`${name} item ${i + 1} must be an object`);
          return null;
        }
        const title = text(it.title, `${name} item ${i + 1} title`, MAX_TITLE, problems);
        const body = text(it.text, `${name} item ${i + 1} text`, MAX_SHORT, problems, true);
        const url = link(it.href, `${name} item ${i + 1} link`, problems, true);
        return title === undefined ? null : { title, text: body, href: url };
      });
      return { id, kind: 'cards', heading, items: items.filter(present) };
    }
    case 'faq': {
      const heading = text(value.heading, `${name} heading`, MAX_TITLE, problems, true);
      const items = array(value.items, `${name} items`, 1, MAX_ITEMS, problems).map((it, i) => {
        if (!isObj(it)) {
          problems.push(`${name} item ${i + 1} must be an object`);
          return null;
        }
        const question = text(it.question, `${name} item ${i + 1} question`, MAX_SHORT, problems);
        const answer = text(it.answer, `${name} item ${i + 1} answer`, MAX_TEXT, problems);
        return question === undefined || answer === undefined ? null : { question, answer };
      });
      return { id, kind: 'faq', heading, items: items.filter(present) };
    }
    case 'cta': {
      const heading = text(value.heading, `${name} heading`, MAX_TITLE, problems);
      const body = text(value.text, `${name} text`, MAX_SHORT, problems, true);
      const cta = button(value.button, `${name} button`, problems);
      return heading === undefined || cta === undefined ? undefined : { id, kind: 'cta', heading, text: body, button: cta };
    }
    case 'blocks': {
      const blocks = array(value.blocks, `${name} blocks`, 0, MAX_BLOCKS, problems)
        .map((b, i) => block(b, `${name} block ${i + 1}`, problems))
        .filter(present);
      return { id, kind: 'blocks', blocks };
    }
    default:
      problems.push(`${label} has an unknown section kind`);
      return undefined;
  }
}

export function validatePage(input: unknown): Result {
  const problems: string[] = [];
  if (!isObj(input)) return { ok: false, problems: ['The page must be an object'] };
  if (input.version !== DOCUMENT_VERSION) problems.push(`The page version must be ${DOCUMENT_VERSION}`);
  const meta = isObj(input.meta) ? input.meta : {};
  const title = text(meta.title, 'Title', MAX_TITLE, problems);
  const description = text(meta.description, 'Description', MAX_SHORT, problems, true);
  const seen = new Set<string>();
  const sections = array(input.sections, 'Sections', 0, MAX_SECTIONS, problems)
    .map((s, i) => section(s, `Section ${i + 1}`, seen, problems))
    .filter(present);
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, value: { version: DOCUMENT_VERSION, meta: { title, description }, sections } };
}

export function validateSite(input: unknown): Result {
  const problems: string[] = [];
  if (!isObj(input)) return { ok: false, problems: ['The site settings must be an object'] };
  if (input.version !== DOCUMENT_VERSION) problems.push(`The site version must be ${DOCUMENT_VERSION}`);
  const siteName = text(input.siteName, 'Site name', MAX_LABEL, problems);
  const defaultDescription = text(input.defaultDescription, 'Default description', MAX_SHORT, problems, true);
  const navigation = array(input.navigation, 'Navigation', 0, MAX_NAV, problems)
    .map((l, i) => navLink(l, `Navigation link ${i + 1}`, problems))
    .filter(present);
  const footer = isObj(input.footer) ? input.footer : {};
  const footerText = text(footer.text, 'Footer text', MAX_SHORT, problems, true);
  const footerLinks = array(footer.links, 'Footer links', 0, MAX_NAV, problems)
    .map((l, i) => navLink(l, `Footer link ${i + 1}`, problems))
    .filter(present);
  const themeResult = validateTheme(migrateTheme(input.theme ?? emptyTheme()));
  if (!themeResult.ok) problems.push(...themeResult.problems);
  const copyResult = validateCopy(input.copy ?? {});
  if (!copyResult.ok) problems.push(...copyResult.problems);
  if (problems.length > 0) return { ok: false, problems };
  return {
    ok: true,
    value: {
      version: DOCUMENT_VERSION,
      siteName,
      defaultDescription,
      navigation,
      footer: { text: footerText, links: footerLinks },
      theme: themeResult.ok ? themeResult.value : emptyTheme(),
      copy: copyResult.ok ? copyResult.value : {},
    },
  };
}

function navLink(value: unknown, field: string, problems: string[]): Obj | undefined {
  if (!isObj(value)) {
    problems.push(`${field} must be an object with a label and a link`);
    return undefined;
  }
  const label = text(value.label, `${field} label`, MAX_LABEL, problems);
  const url = link(value.href, `${field} link`, problems);
  return label && url ? { label, href: url } : undefined;
}

export function validateDocument(kind: DocumentKind, input: unknown): Result {
  return kind === 'page' ? validatePage(input) : validateSite(input);
}

/** The starting content of a new page. */
export function emptyPage(title: string): Obj {
  return { version: DOCUMENT_VERSION, meta: { title }, sections: [] };
}

/** The starting content of the site settings. */
export function emptySite(): Obj {
  return {
    version: DOCUMENT_VERSION,
    siteName: 'My site',
    navigation: [],
    footer: { links: [] },
    theme: emptyTheme(),
    copy: {},
  };
}
