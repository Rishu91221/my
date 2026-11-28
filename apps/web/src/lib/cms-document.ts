/**
 * Shapes of CMS documents (pages and site settings), mirrored from the API's document rules (apps/api/src/cms/document.rules.ts).
 * Shared by the public renderer and the admin editor. Keep the two in step: the API is what refuses bad data.
 */

export const DEFAULT_LOCALE = 'en';
export const LOCALES = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
] as const;
export type LocaleCode = (typeof LOCALES)[number]['code'];

export type Link = { label: string; href: string };
export type Image = { src: string; alt: string; caption?: string };

export type Block =
  | { kind: 'heading'; level: 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | ({ kind: 'image' } & Image)
  | ({ kind: 'button' } & Link)
  | { kind: 'quote'; text: string; cite?: string }
  | { kind: 'divider' };
export type BlockKind = Block['kind'];

export type Section =
  | { id: string; kind: 'hero'; heading: string; subheading?: string; cta?: Link }
  | { id: string; kind: 'cards'; heading?: string; items: { title: string; text?: string; href?: string }[] }
  | { id: string; kind: 'faq'; heading?: string; items: { question: string; answer: string }[] }
  | { id: string; kind: 'cta'; heading: string; text?: string; button: Link }
  | { id: string; kind: 'blocks'; blocks: Block[] };
export type SectionKind = Section['kind'];

export type PageDocument = {
  version: 1;
  meta: { title: string; description?: string };
  sections: Section[];
};

import { emptyThemeTokens, themeFromStored, type ThemeTokens } from './theme';

export type SiteDocument = {
  version: 1;
  siteName: string;
  defaultDescription?: string;
  navigation: Link[];
  footer: { text?: string; links: Link[] };
  theme: ThemeTokens;
  /** Overrides for built-in site text, keyed as in content/copy.catalogue.ts. Empty means built-in text everywhere. */
  copy: Record<string, string>;
};

export const SECTION_LABELS: Record<SectionKind, string> = {
  hero: 'Hero',
  cards: 'Cards',
  faq: 'Questions and answers',
  cta: 'Call to action',
  blocks: 'Free-form content',
};

export const BLOCK_LABELS: Record<BlockKind, string> = {
  heading: 'Heading',
  paragraph: 'Paragraph',
  list: 'List',
  image: 'Image',
  button: 'Button',
  quote: 'Quote',
  divider: 'Divider',
};

/** An id no other section on the page uses, such as "hero-2". */
export function uniqueId(prefix: string, taken: string[]): string {
  let n = 1;
  while (taken.includes(`${prefix}-${n}`)) n += 1;
  return `${prefix}-${n}`;
}

export function newSection(kind: SectionKind, takenIds: string[]): Section {
  const id = uniqueId(kind, takenIds);
  switch (kind) {
    case 'hero':
      return { id, kind, heading: 'Your heading' };
    case 'cards':
      return { id, kind, items: [{ title: 'Card title' }] };
    case 'faq':
      return { id, kind, items: [{ question: 'Question?', answer: 'Answer.' }] };
    case 'cta':
      return { id, kind, heading: 'Call to action', button: { label: 'Get in touch', href: '/contact' } };
    case 'blocks':
      return { id, kind, blocks: [] };
  }
}

export function newBlock(kind: BlockKind): Block {
  switch (kind) {
    case 'heading':
      return { kind, level: 2, text: 'Heading' };
    case 'paragraph':
      return { kind, text: 'Write here.' };
    case 'list':
      return { kind, ordered: false, items: ['Item'] };
    case 'image':
      return { kind, src: '/images/placeholder.jpg', alt: 'Describe the image' };
    case 'button':
      return { kind, label: 'Button', href: '/contact' };
    case 'quote':
      return { kind, text: 'Quote' };
    case 'divider':
      return { kind };
  }
}

export function emptyPageDocument(title: string): PageDocument {
  return { version: 1, meta: { title }, sections: [] };
}

export function emptySiteDocument(): SiteDocument {
  return { version: 1, siteName: 'My site', navigation: [], footer: { links: [] }, theme: emptyThemeTokens(), copy: {} };
}

/** Site settings saved before theme tokens hold { primaryColor }. This returns the same settings in the current shape. */
export function normaliseSite(doc: SiteDocument): SiteDocument {
  return { ...doc, theme: themeFromStored(doc.theme), copy: doc.copy ?? {} };
}
