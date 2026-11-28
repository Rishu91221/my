'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { adminApi, errorMessage } from '@/lib/admin-api';

type Step = { id: number; position: number; delayDays: number; subject: string; body: string };
type Sequence = { id: number; name: string; steps: Step[] };

export default function NurturePage() {
  const [sequences, setSequences] = useState<Sequence[]>([]);
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const [delayDays, setDelayDays] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [contactId, setContactId] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const s = await adminApi<Sequence[]>('/admin/marketing/nurture/sequences');
      setSequences(s);
      setSelected((cur) => cur ?? s[0]?.id ?? null);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(fn: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
      setNotice(success);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const current = sequences.find((s) => s.id === selected) ?? null;

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6">
      <h1 className="text-3xl font-semibold text-primary">Nurture sequences</h1>
      <p className="text-secondary">Each step is sent after its delay, counted from the step before it. Only contacts who have granted email marketing consent can be enrolled.</p>

      {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}
      {notice && <p role="status" className="text-sm text-primary">{notice}</p>}

      <Card className="space-y-3 p-4">
        <h2 className="font-semibold text-primary">New sequence</h2>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-secondary">Name
            <input aria-label="Sequence name" value={name} onChange={(e) => setName(e.target.value)} className="mt-1 block h-9 w-64 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary" />
          </label>
          <Button onClick={() => run(() => adminApi('/admin/marketing/nurture/sequences', { method: 'POST', body: { name } }), 'Sequence created').then(() => setName(''))} disabled={busy || name.trim() === ''}>Create</Button>
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <h2 className="font-semibold text-primary">Sequence</h2>
        {sequences.length === 0 ? (
          <p className="text-sm text-secondary">No sequences yet.</p>
        ) : (
          <>
            <label className="text-xs text-secondary">Choose
              <select aria-label="Choose sequence" value={selected ?? ''} onChange={(e) => setSelected(Number(e.target.value))} className="mt-1 block h-9 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary">
                {sequences.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            {current && (
              <>
                <ol className="space-y-2 text-sm">
                  {current.steps.length === 0 && <li className="text-secondary">No steps yet.</li>}
                  {current.steps.map((st) => (
                    <li key={st.id} className="rounded-lg border border-subtle p-3">
                      <span className="font-medium text-primary">Step {st.position + 1}: {st.subject}</span>
                      <span className="text-secondary"> · after {st.delayDays} day{st.delayDays === 1 ? '' : 's'}</span>
                    </li>
                  ))}
                </ol>
                <div className="space-y-2 rounded-lg border border-subtle p-3">
                  <p className="text-xs text-secondary">Add step</p>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="text-xs text-secondary">Delay (days)
                      <input type="number" min={0} max={365} aria-label="Delay in days" value={delayDays} onChange={(e) => setDelayDays(e.target.value)} className="mt-1 block h-9 w-24 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary" />
                    </label>
                    <label className="text-xs text-secondary">Subject
                      <input aria-label="Step subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="mt-1 block h-9 w-64 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary" />
                    </label>
                  </div>
                  <label className="block text-xs text-secondary">Body
                    <textarea aria-label="Step body" value={body} onChange={(e) => setBody(e.target.value)} rows={4} className="mt-1 block w-full rounded-lg border border-subtle bg-bg-elevated px-2 py-1 text-sm text-primary" />
                  </label>
                  <Button onClick={() => run(() => adminApi(`/admin/marketing/nurture/sequences/${current.id}/steps`, { method: 'POST', body: { delayDays: Number(delayDays), subject, body } }), 'Step added').then(() => { setDelayDays(''); setSubject(''); setBody(''); })} disabled={busy || delayDays === '' || subject.trim() === '' || body.trim() === ''}>Add step</Button>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-xs text-secondary">Contact ID
                    <input inputMode="numeric" aria-label="Contact ID to enrol" value={contactId} onChange={(e) => setContactId(e.target.value)} className="mt-1 block h-9 w-32 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary" />
                  </label>
                  <Button onClick={() => run(() => adminApi(`/admin/marketing/nurture/sequences/${current.id}/enrollments`, { method: 'POST', body: { contactId: Number(contactId) } }), 'Contact enrolled').then(() => setContactId(''))} disabled={busy || contactId === ''}>Enrol contact</Button>
                </div>
              </>
            )}
          </>
        )}
      </Card>
    </main>
  );
}
