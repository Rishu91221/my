'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { adminApi, errorMessage } from '@/lib/admin-api';

type Section = { title: string; items: string[] };
type ScopeDoc = { title: string; summary: string; sections: Section[]; warnings: string[] };
type Polished = ScopeDoc & { polished: string | null; note: string | null };

const BUDGETS: Array<[string, string]> = [
  ['under_5k', 'Under 5,000'],
  ['5k_15k', '5,000 to 15,000'],
  ['15k_50k', '15,000 to 50,000'],
  ['50k_plus', '50,000 and above'],
  ['unsure', 'Not yet decided'],
];

/** One item per line. Blank lines are ignored by the API. */
const lines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);

export default function ScopeGenerator() {
  const [projectName, setProjectName] = useState('');
  const [goals, setGoals] = useState('');
  const [services, setServices] = useState('');
  const [features, setFeatures] = useState('');
  const [timelineWeeks, setTimelineWeeks] = useState(12);
  const [budgetBand, setBudgetBand] = useState('15k_50k');
  const [doc, setDoc] = useState<ScopeDoc | null>(null);
  const [polished, setPolished] = useState<Polished | null>(null);
  const [busy, setBusy] = useState<'' | 'generate' | 'polish'>('');
  const [error, setError] = useState('');

  const payload = () => ({ projectName, goals: lines(goals), services: lines(services), features: lines(features), timelineWeeks, budgetBand });

  async function run(kind: 'generate' | 'polish') {
    setBusy(kind);
    setError('');
    try {
      if (kind === 'generate') {
        setDoc(await adminApi<ScopeDoc>('/admin/scope/generate', { method: 'POST', body: payload() }));
        setPolished(null);
      } else {
        const result = await adminApi<Polished>('/admin/scope/polish', { method: 'POST', body: payload() });
        setPolished(result);
        setDoc(result);
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy('');
    }
  }

  const field = 'mt-1 w-full rounded-xl border border-subtle bg-bg-elevated px-3 py-2 text-sm text-primary';

  return (
    <main className="container-page space-y-10 py-12">
      <div>
        <Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-sm text-muted hover:text-primary">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Dashboard
        </Link>
        <h1 className="mt-2 text-h2">Project scope generator</h1>
        <p className="text-secondary">Builds a scope document from a brief. It works without AI. AI polish only rewords the wording and keeps every figure.</p>
      </div>

      <Card className="space-y-4 p-6">
        <label className="block text-sm font-semibold text-primary">
          Project name
          <input className={field} value={projectName} onChange={(e) => setProjectName(e.target.value)} maxLength={120} />
        </label>
        <label className="block text-sm font-semibold text-primary">
          Goals (one per line)
          <textarea className={field} rows={3} value={goals} onChange={(e) => setGoals(e.target.value)} />
        </label>
        <label className="block text-sm font-semibold text-primary">
          Services (one per line)
          <textarea className={field} rows={3} value={services} onChange={(e) => setServices(e.target.value)} />
        </label>
        <label className="block text-sm font-semibold text-primary">
          Features (one per line)
          <textarea className={field} rows={4} value={features} onChange={(e) => setFeatures(e.target.value)} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold text-primary">
            Timeline in weeks (4 to 104)
            <input className={field} type="number" min={4} max={104} value={timelineWeeks} onChange={(e) => setTimelineWeeks(Number(e.target.value))} />
          </label>
          <label className="block text-sm font-semibold text-primary">
            Budget band
            <select className={field} value={budgetBand} onChange={(e) => setBudgetBand(e.target.value)}>
              {BUDGETS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => run('generate')} disabled={busy !== ''}>
            {busy === 'generate' ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Generating" /> : 'Generate scope'}
          </Button>
          <Button variant="secondary" onClick={() => run('polish')} disabled={busy !== ''}>
            {busy === 'polish' ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Polishing" /> : 'Polish wording with AI'}
          </Button>
        </div>
        {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}
      </Card>

      {doc && (
        <Card className="space-y-6 p-6">
          <div>
            <h2 className="font-semibold text-primary">{doc.title}</h2>
            <p className="text-secondary">{doc.summary}</p>
          </div>
          {doc.warnings.length > 0 && (
            <ul className="space-y-1 text-sm text-brand-warning">
              {doc.warnings.map((w) => <li key={w}>{w}</li>)}
            </ul>
          )}
          {doc.sections.map((section) => (
            <section key={section.title}>
              <h3 className="font-semibold text-primary">{section.title}</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-secondary">
                {section.items.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </section>
          ))}
          {polished && (
            <section>
              <h3 className="font-semibold text-primary">AI polished wording</h3>
              {polished.polished ? (
                <p className="mt-2 whitespace-pre-wrap text-sm text-secondary">{polished.polished}</p>
              ) : (
                <p className="mt-2 text-sm text-muted">{polished.note}</p>
              )}
            </section>
          )}
        </Card>
      )}
    </main>
  );
}
