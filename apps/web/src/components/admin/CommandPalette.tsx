'use client';

import { useEffect, useMemo, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useRouter } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import { ADMIN_COMMANDS, filterCommands, moveIndex } from '@/lib/palette';

/**
 * Ctrl+K or Cmd+K opens a page finder from any admin page. Arrow keys move, Enter opens, Escape closes.
 * Results are listed as options so screen readers announce the highlighted page.
 */
export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const results = useMemo(() => filterCommands(query, ADMIN_COMMANDS), [query]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActive(0);
    }
  }, [open]);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  const onInputKey = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((i) => moveIndex(i, 1, results.length));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) => moveIndex(i, -1, results.length));
    } else if (event.key === 'Enter') {
      const choice = results[active];
      if (choice) {
        event.preventDefault();
        go(choice.href);
      }
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button type="button" className="fixed bottom-4 right-4 z-40 rounded-full border border-subtle bg-surface px-4 py-2 text-sm font-medium text-primary shadow-md hover:bg-surface/80">
          Go to… <span className="opacity-70">Ctrl K</span>
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-24 z-50 w-[min(92vw,36rem)] -translate-x-1/2 rounded-2xl border border-subtle bg-surface p-3 shadow-xl">
          <Dialog.Title className="sr-only">Go to a page</Dialog.Title>
          <Dialog.Description className="sr-only">Type a page name, then use the arrow keys and Enter.</Dialog.Description>
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={results[active] ? `palette-${results[active].id}` : undefined}
            aria-label="Page name"
            placeholder="Go to a page…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onInputKey}
            className="h-11 w-full rounded-xl border border-subtle bg-surface px-3 text-primary focus:outline-none focus:ring-2 focus:ring-brand/40"
          />
          <ul id="palette-list" role="listbox" className="mt-2 max-h-80 overflow-y-auto">
            {results.map((command, i) => (
              <li
                key={command.id}
                id={`palette-${command.id}`}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => go(command.href)}
                className={`flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 ${i === active ? 'bg-brand/15' : ''}`}
              >
                <span className="font-medium text-primary">{command.label}</span>
                <span className="text-xs text-primary/70">{command.group}</span>
              </li>
            ))}
            {results.length === 0 && <li className="px-3 py-2 text-sm text-primary/80">No matching page.</li>}
          </ul>
          <p className="mt-2 px-1 text-xs text-primary/70">↑ ↓ to move · Enter to open · Esc to close</p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
