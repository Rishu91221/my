'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { Button } from './Button';

type Props = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Every destructive action asks first. Escape and the overlay cancel, unless a request is already running. */
export function ConfirmDialog({ open, title, description, confirmLabel = 'Confirm', busy = false, onConfirm, onCancel }: Props) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next && !busy) onCancel(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,28rem)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-subtle bg-surface p-6 shadow-xl">
          <Dialog.Title className="text-lg font-semibold text-primary">{title}</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-primary/80">{description}</Dialog.Description>
          <div className="mt-6 flex justify-end gap-3">
            <Button variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
            <Button onClick={onConfirm} disabled={busy}>{busy ? 'Working…' : confirmLabel}</Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
