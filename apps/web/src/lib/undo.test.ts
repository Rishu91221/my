import { describe, expect, it } from 'vitest';
import { latestEntry, liveEntries, MAX_UNDO, pushEntry, removeEntry, UNDO_WINDOW_MS } from './undo';

describe('undo window', () => {
  it('the latest live entry is the one undone', () => {
    let stack = pushEntry([], 1, 'Deleted view A', 0);
    stack = pushEntry(stack, 2, 'Deleted view B', 100);
    expect(latestEntry(stack, 200)?.id).toBe(2);
  });

  it('entries expire after the window', () => {
    const stack = pushEntry([], 1, 'Deleted view A', 0);
    expect(liveEntries(stack, UNDO_WINDOW_MS - 1)).toHaveLength(1);
    expect(liveEntries(stack, UNDO_WINDOW_MS)).toHaveLength(0);
    expect(latestEntry(stack, UNDO_WINDOW_MS)).toBeUndefined();
  });

  it('keeps at most the last few entries', () => {
    let stack: ReturnType<typeof pushEntry> = [];
    for (let i = 1; i <= MAX_UNDO + 3; i += 1) stack = pushEntry(stack, i, `Action ${i}`, 0);
    expect(stack).toHaveLength(MAX_UNDO);
    expect(stack[0].id).toBe(4);
  });

  it('removing an entry takes out only that one', () => {
    let stack = pushEntry([], 1, 'A', 0);
    stack = pushEntry(stack, 2, 'B', 0);
    expect(removeEntry(stack, 2).map((e) => e.id)).toEqual([1]);
  });
});
