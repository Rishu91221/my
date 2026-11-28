import { describe, expect, it } from 'vitest';
import { parseWeeks, recommend, scopeDocument } from './consultant';

describe('project consultant', () => {
  it('reads weeks from the service timeline text', () => {
    expect(parseWeeks('3-8 weeks')).toEqual({ min: 3, max: 8 });
    expect(parseWeeks('soon')).toBeNull();
  });

  it('returns at most three services, all from the chosen project type', () => {
    const picks = recommend('app', 'over-500k', 'flexible');
    expect(picks.length).toBeLessThanOrEqual(3);
    const allowed = ['app-development', 'android-development', 'ios-development', 'cross-platform-development', 'mvp-development'];
    for (const p of picks) expect(allowed).toContain(p.slug);
  });

  it('ranks services that fit the budget above those that do not', () => {
    const picks = recommend('software', 'under-50k', 'flexible');
    const fitting = picks.filter((p) => p.fitsBudget);
    const notFitting = picks.filter((p) => !p.fitsBudget);
    if (fitting.length && notFitting.length) {
      expect(picks.indexOf(fitting[0])).toBeLessThan(picks.indexOf(notFitting[0]));
    }
  });

  it('an unknown project type gives no recommendations', () => {
    expect(recommend('nonsense' as never, 'under-50k', 'asap')).toEqual([]);
  });

  it('the scope document names the answers and the next steps', () => {
    const doc = scopeDocument({ type: 'web', budget: '50k-150k', timeline: 'asap', goals: 'Sell online' }, []);
    expect(doc).toContain('Sell online');
    expect(doc).toContain('Next steps');
    expect(doc).toContain('To be confirmed in discovery.');
  });
});
