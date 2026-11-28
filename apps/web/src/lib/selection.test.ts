import { describe, expect, it } from 'vitest';
import { pruneSelection, toggleAll, toggleId } from './selection';

describe('selection', () => {
  it('toggleId adds and removes without changing the set it was given', () => {
    const start = new Set<string>(['a']);
    const added = toggleId(start, 'b');
    expect([...added].sort()).toEqual(['a', 'b']);
    expect([...start]).toEqual(['a']);
    expect([...toggleId(added, 'a')]).toEqual(['b']);
  });

  it('toggleAll selects only the visible rows, then clears only those rows', () => {
    const hiddenOne = 'hidden';
    const selected = new Set<string>([hiddenOne]);
    const all = toggleAll(selected, ['x', 'y']);
    expect([...all].sort()).toEqual(['hidden', 'x', 'y']);
    const cleared = toggleAll(all, ['x', 'y']);
    expect([...cleared]).toEqual([hiddenOne]);
  });

  it('pruneSelection drops rows that are no longer visible', () => {
    expect([...pruneSelection(new Set(['a', 'b', 'c']), ['b', 'c', 'd'])].sort()).toEqual(['b', 'c']);
  });
});
