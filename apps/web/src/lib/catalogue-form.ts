/**
 * Converts between a catalogue record and the flat text fields the admin editor shows.
 * Pure: no React and no fetch. The API validates the result; this only parses the text.
 */
import type { CatalogueKind } from './catalogue';

export type CatalogueForm = Record<string, string>;

type FieldType = 'text' | 'multiline' | 'list' | 'csv' | 'faq' | 'number';

export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  path: string[];
  hint?: string;
}

export const SERVICE_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Name', type: 'text', path: ['name'] },
  { key: 'summary', label: 'Summary', type: 'text', path: ['summary'] },
  { key: 'description', label: 'Description', type: 'multiline', path: ['description'], hint: 'At least 80 characters.' },
  { key: 'deliverables', label: 'Deliverables', type: 'list', path: ['deliverables'], hint: 'One per line. At least three.' },
  { key: 'features', label: 'Features', type: 'list', path: ['features'], hint: 'One per line. At least three.' },
  { key: 'technologies', label: 'Technologies', type: 'list', path: ['technologies'], hint: 'One per line.' },
  {
    key: 'faqs',
    label: 'FAQs',
    type: 'faq',
    path: ['faqs'],
    hint: 'Question on the first line, answer on the lines below. Leave a blank line between FAQs. At least four.',
  },
  { key: 'pricingModel', label: 'Pricing model', type: 'text', path: ['pricing', 'model'], hint: 'fixed, milestone, retainer or estimate-led' },
  { key: 'pricingBasis', label: 'Pricing basis', type: 'text', path: ['pricing', 'basis'] },
  { key: 'enquiryForm', label: 'Enquiry form', type: 'text', path: ['enquiry', 'form'] },
  { key: 'enquiryOwnerRole', label: 'Enquiry owner role', type: 'text', path: ['enquiry', 'ownerRole'] },
  { key: 'firstResponseHours', label: 'First response (hours)', type: 'number', path: ['enquiry', 'firstResponseHours'] },
];

export const INDUSTRY_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Name', type: 'text', path: ['name'] },
  { key: 'summary', label: 'Summary', type: 'text', path: ['summary'] },
  { key: 'description', label: 'Description', type: 'multiline', path: ['description'], hint: 'At least 80 characters.' },
  { key: 'challenges', label: 'Challenges', type: 'list', path: ['challenges'], hint: 'One per line. At least three.' },
  { key: 'solutions', label: 'Solutions', type: 'list', path: ['solutions'], hint: 'One per line. At least three.' },
  {
    key: 'faqs',
    label: 'FAQs',
    type: 'faq',
    path: ['faqs'],
    hint: 'Question on the first line, answer below it. Leave a blank line between FAQs. At least four.',
  },
  { key: 'relatedServices', label: 'Related services', type: 'csv', path: ['relatedServices'], hint: 'Service slugs, comma separated.' },
];

export function fieldsFor(kind: CatalogueKind): FieldDef[] {
  return kind === 'services' ? SERVICE_FIELDS : INDUSTRY_FIELDS;
}

function getPath(obj: unknown, path: string[]): unknown {
  return path.reduce<unknown>(
    (acc, key) => (acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[key] : undefined),
    obj,
  );
}

function setPath(obj: Record<string, unknown>, path: string[], value: unknown): void {
  let cur: Record<string, unknown> = obj;
  for (const key of path.slice(0, -1)) {
    if (typeof cur[key] !== 'object' || cur[key] === null) cur[key] = {};
    cur = cur[key] as Record<string, unknown>;
  }
  cur[path[path.length - 1]] = value;
}

/** Non-empty trimmed lines. */
export function parseLines(text: string): string[] {
  return text.split('\n').map((s) => s.trim()).filter(Boolean);
}

export function parseCsv(text: string): string[] {
  return text.split(',').map((s) => s.trim()).filter(Boolean);
}

/** Blocks are separated by a blank line. The first line of a block is the question; the rest is the answer. */
export function parseFaqs(text: string): { question: string; answer: string }[] {
  return text
    .split(/\n\s*\n/)
    .map((block) => parseLines(block))
    .filter((block) => block.length > 0)
    .map((block) => ({ question: block[0] ?? '', answer: block.slice(1).join(' ') }));
}

export function formatFaqs(faqs: unknown): string {
  if (!Array.isArray(faqs)) return '';
  return faqs
    .map((f: { question?: string; answer?: string }) => `${f.question ?? ''}\n${f.answer ?? ''}`)
    .join('\n\n');
}

export function recordToForm(kind: CatalogueKind, record: unknown): CatalogueForm {
  const form: CatalogueForm = {};
  for (const field of fieldsFor(kind)) {
    const value = getPath(record, field.path);
    switch (field.type) {
      case 'list':
        form[field.key] = Array.isArray(value) ? value.join('\n') : '';
        break;
      case 'csv':
        form[field.key] = Array.isArray(value) ? value.join(', ') : '';
        break;
      case 'faq':
        form[field.key] = formatFaqs(value);
        break;
      default:
        form[field.key] = value === undefined || value === null ? '' : String(value);
    }
  }
  return form;
}

/**
 * Builds a record from the form. Fields the editor does not show (such as the linked case study id)
 * are kept from the base record. Returns the problems with the text, if any; the API checks the rest.
 */
export function formToRecord(
  kind: CatalogueKind,
  base: unknown,
  form: CatalogueForm,
  slug: string,
): { ok: true; record: Record<string, unknown> } | { ok: false; errors: string[] } {
  const record = JSON.parse(JSON.stringify(base ?? {})) as Record<string, unknown>;
  const errors: string[] = [];
  for (const field of fieldsFor(kind)) {
    const raw = form[field.key] ?? '';
    let value: unknown;
    switch (field.type) {
      case 'text':
      case 'multiline':
        value = raw.trim();
        break;
      case 'list':
        value = parseLines(raw);
        break;
      case 'csv':
        value = parseCsv(raw);
        break;
      case 'faq':
        value = parseFaqs(raw);
        break;
      case 'number': {
        const n = Number(raw.trim());
        if (raw.trim() === '' || !Number.isInteger(n)) {
          errors.push(`${field.label} must be a whole number`);
          value = raw.trim();
        } else {
          value = n;
        }
        break;
      }
    }
    setPath(record, field.path, value);
  }
  record.slug = slug;
  return errors.length > 0 ? { ok: false, errors } : { ok: true, record };
}
