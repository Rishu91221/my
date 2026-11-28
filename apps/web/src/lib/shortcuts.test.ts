import { describe, expect, it } from 'vitest';
import { INITIAL_STATE, isTypingTarget, NAV_KEYS, SEQUENCE_TIMEOUT_MS, step } from './shortcuts';

describe('keyboard shortcuts', () => {
  it('g then a letter navigates to that section', () => {
    const first = step(INITIAL_STATE, 'g', 1000);
    expect(first.action).toBeNull();
    const second = step(first.state, 'c', 1200);
    expect(second.action).toEqual({ type: 'navigate', href: '/admin/dashboard/crm' });
    expect(second.state).toEqual(INITIAL_STATE);
  });

  it('the g prefix expires after the timeout', () => {
    const first = step(INITIAL_STATE, 'g', 1000);
    const late = step(first.state, 'c', 1000 + SEQUENCE_TIMEOUT_MS + 1);
    expect(late.action).toBeNull();
  });

  it('an unknown letter after g does nothing and resets', () => {
    const first = step(INITIAL_STATE, 'g', 0);
    const second = step(first.state, 'z', 100);
    expect(second.action).toBeNull();
    expect(second.state).toEqual(INITIAL_STATE);
  });

  it('? opens help from any state', () => {
    expect(step(INITIAL_STATE, '?', 0).action).toEqual({ type: 'help' });
    expect(step({ prefix: 'g', at: 0 }, '?', 10).action).toEqual({ type: 'help' });
  });

  it('every nav key points inside the admin dashboard', () => {
    for (const target of Object.values(NAV_KEYS)) {
      expect(target.href.startsWith('/admin/dashboard')).toBe(true);
    }
  });

  it('shortcuts do not fire while typing in a field', () => {
    expect(isTypingTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isTypingTarget({ tagName: 'textarea' })).toBe(true);
    expect(isTypingTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
    expect(isTypingTarget({ tagName: 'BUTTON' })).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});
