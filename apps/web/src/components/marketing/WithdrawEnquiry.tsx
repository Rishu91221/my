'use client';

import { useState } from 'react';

/** Withdrawing needs a click, so a link scanner never erases a saved enquiry on its own. */
export function WithdrawEnquiry({ token }: { token: string }) {
  const [state, setState] = useState<'idle' | 'working' | 'done' | 'error'>('idle');

  async function withdraw() {
    setState('working');
    try {
      const res = await fetch(`/api/v1/public/enquiry-drafts/${token}/withdraw`, { method: 'POST' });
      setState(res.ok ? 'done' : 'error');
    } catch {
      setState('error');
    }
  }

  if (state === 'done') return <p role="status" className="text-secondary">Your saved enquiry has been erased. Thank you.</p>;
  return (
    <div className="space-y-4">
      <p className="text-secondary">Withdrawing erases the enquiry you saved. You can still contact us at any time.</p>
      <button type="button" onClick={withdraw} disabled={state === 'working'} className="rounded-xl bg-brand-danger-fill px-5 py-3 font-semibold text-white disabled:opacity-50">
        {state === 'working' ? 'Erasing…' : 'Withdraw and erase my enquiry'}
      </button>
      {state === 'error' && <p role="alert" className="text-sm text-brand-danger">We could not complete that. Please try again, or contact us.</p>}
    </div>
  );
}
