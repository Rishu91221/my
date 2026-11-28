/** Row selection for bulk actions. Every function returns a new Set, so React state updates stay simple. */

export function toggleId<T>(selected: ReadonlySet<T>, id: T): Set<T> {
  const next = new Set(selected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** Selects every visible row, or clears them when they are all already selected. Rows hidden by a filter are left alone. */
export function toggleAll<T>(selected: ReadonlySet<T>, visible: readonly T[]): Set<T> {
  const allOn = visible.length > 0 && visible.every((id) => selected.has(id));
  const next = new Set(selected);
  for (const id of visible) {
    if (allOn) next.delete(id);
    else next.add(id);
  }
  return next;
}

/** Drops selected rows that are no longer on screen, so a bulk action never acts on something hidden. */
export function pruneSelection<T>(selected: ReadonlySet<T>, visible: readonly T[]): Set<T> {
  const keep = new Set(visible);
  return new Set([...selected].filter((id) => keep.has(id)));
}
