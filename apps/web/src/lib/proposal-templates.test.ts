import { describe, expect, it } from 'vitest';
import { templateProblem, unknownPlaceholders } from './proposal-templates';

const body = 'Dear {{client_name}}, quote {{quote_number}} totals {{total}}.';

describe('proposal template rules', () => {
  it('accepts a template with known placeholders', () => {
    expect(templateProblem('Standard proposal', body)).toBeNull();
  });

  it('refuses a misspelt placeholder and names it', () => {
    expect(unknownPlaceholders('Hi {{client_nmae}} and {{client_nmae}}')).toEqual(['client_nmae']);
    expect(templateProblem('Standard proposal', 'Hi {{client_nmae}}, here is the plan for you.')).toMatch(/client_nmae/);
  });

  it('checks name and body length', () => {
    expect(templateProblem('ab', body)).toMatch(/name/);
    expect(templateProblem('Standard', 'too short')).toMatch(/body/);
  });
});
