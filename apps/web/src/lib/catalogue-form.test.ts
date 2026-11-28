import { describe, expect, it } from 'vitest';
import { formToRecord, parseFaqs, parseLines, recordToForm } from './catalogue-form';

const service = {
  slug: 'seo',
  name: 'SEO',
  summary: 'Search work',
  description: 'x'.repeat(90),
  deliverables: ['A', 'B', 'C'],
  features: ['F1', 'F2', 'F3'],
  technologies: ['Search Console'],
  faqs: [
    { question: 'Q1?', answer: 'A1' },
    { question: 'Q2?', answer: 'A2' },
    { question: 'Q3?', answer: 'A3' },
    { question: 'Q4?', answer: 'A4' },
  ],
  caseStudy: { kind: 'linked', workItemId: 'wi_9' },
  pricing: { model: 'retainer', basis: 'Monthly' },
  enquiry: { form: 'project-enquiry', ownerRole: 'sales lead', firstResponseHours: 24 },
};

describe('catalogue form parsing', () => {
  it('drops blank lines and trims each line', () => {
    expect(parseLines('  one \n\n two\n   \nthree ')).toEqual(['one', 'two', 'three']);
  });

  it('reads FAQ blocks separated by blank lines', () => {
    const faqs = parseFaqs('How long?\nSix weeks.\n\nCan we edit?\nYes,\nthrough the CMS.');
    expect(faqs).toEqual([
      { question: 'How long?', answer: 'Six weeks.' },
      { question: 'Can we edit?', answer: 'Yes, through the CMS.' },
    ]);
  });

  it('round-trips a service record through the form', () => {
    const form = recordToForm('services', service);
    const back = formToRecord('services', service, form, 'seo');
    expect(back.ok).toBe(true);
    if (back.ok) {
      expect(back.record).toEqual(service);
    }
  });

  it('keeps fields the editor does not show, such as the linked work item', () => {
    const form = recordToForm('services', service);
    form.name = 'Search engine optimisation';
    const back = formToRecord('services', service, form, 'seo');
    expect(back.ok).toBe(true);
    if (back.ok) {
      expect(back.record.name).toBe('Search engine optimisation');
      expect(back.record.caseStudy).toEqual({ kind: 'linked', workItemId: 'wi_9' });
    }
  });

  it('reports a first response time that is not a whole number', () => {
    const form = recordToForm('services', service);
    form.firstResponseHours = 'soon';
    const back = formToRecord('services', service, form, 'seo');
    expect(back.ok).toBe(false);
    if (!back.ok) expect(back.errors[0]).toContain('whole number');
  });

  it('parses industry related services from a comma-separated list', () => {
    const industry = { slug: 'retail', name: 'Retail', relatedServices: ['e-commerce', 'crm'] };
    const form = recordToForm('industries', industry);
    expect(form.relatedServices).toBe('e-commerce, crm');
    form.relatedServices = 'seo,  cloud ,';
    const back = formToRecord('industries', industry, form, 'retail');
    expect(back.ok && back.record.relatedServices).toEqual(['seo', 'cloud']);
  });
});
