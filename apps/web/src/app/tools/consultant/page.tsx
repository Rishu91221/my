'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Textarea } from '@/components/ui/Textarea';
import { AiConsultantChat } from '@/components/marketing/AiConsultantChat';
import { BUDGETS, PROJECT_TYPES, recommend, scopeDocument, TIMELINES, type Budget, type ProjectType, type Timeline } from '@/lib/consultant';

const selectClass = 'h-11 w-full rounded-xl border border-subtle bg-surface px-3 text-primary';

/** A guided project consultant: answers in, recommended services and a scope draft out. Rules, not a language model. */
export default function ConsultantPage() {
  const [type, setType] = useState<ProjectType | ''>('');
  const [budget, setBudget] = useState<Budget | ''>('');
  const [timeline, setTimeline] = useState<Timeline | ''>('');
  const [goals, setGoals] = useState('');
  const [result, setResult] = useState<{ picks: ReturnType<typeof recommend>; doc: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const run = () => {
    if (!type || !budget || !timeline) return;
    const picks = recommend(type, budget, timeline);
    setResult({ picks, doc: scopeDocument({ type, budget, timeline, goals }, picks) });
    setCopied(false);
  };

  const copy = async () => {
    if (!result) return;
    await navigator.clipboard?.writeText(result.doc);
    setCopied(true);
  };

  return (
    <div className="container-page space-y-12 py-24 md:py-28">
      <header className="max-w-3xl space-y-4">
        <Badge>Project consultant</Badge>
        <h1 className="text-h1">Find the right starting point</h1>
        <p className="text-lg text-secondary">
          Answer four questions. You get the services that usually fit, and a scope draft you can send us.
          This guided tool follows fixed rules; a person reviews every proposal.
        </p>
      </header>

      <Card className="max-w-3xl space-y-6 p-8">
        <label className="block space-y-2">
          <span className="text-sm font-medium">What do you need?</span>
          <select className={selectClass} value={type} onChange={(e) => setType(e.target.value as ProjectType)}>
            <option value="">Choose one</option>
            {PROJECT_TYPES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </label>
        <label className="block space-y-2">
          <span className="text-sm font-medium">Your budget</span>
          <select className={selectClass} value={budget} onChange={(e) => setBudget(e.target.value as Budget)}>
            <option value="">Choose one</option>
            {BUDGETS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
          </select>
        </label>
        <label className="block space-y-2">
          <span className="text-sm font-medium">When do you need it?</span>
          <select className={selectClass} value={timeline} onChange={(e) => setTimeline(e.target.value as Timeline)}>
            <option value="">Choose one</option>
            {TIMELINES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>
        <label className="block space-y-2">
          <span className="text-sm font-medium">What should it achieve? (optional)</span>
          <Textarea rows={4} maxLength={500} value={goals} onChange={(e) => setGoals(e.target.value)} />
        </label>
        <Button size="lg" onClick={run} disabled={!type || !budget || !timeline}>Show my starting point</Button>
      </Card>

      <section aria-labelledby="ai-consultant" className="max-w-3xl space-y-4">
        <h2 id="ai-consultant" className="text-h2">Ask the AI consultant</h2>
        <AiConsultantChat />
      </section>

      {result && (
        <section aria-live="polite" className="max-w-3xl space-y-8">
          <div className="space-y-4">
            <h2 className="text-h2">Services that usually fit</h2>
            {result.picks.length === 0 ? (
              <p className="text-secondary">No direct match. Tell us about it on the contact page and we will reply personally.</p>
            ) : (
              <ul className="space-y-4">
                {result.picks.map((p) => (
                  <li key={p.slug}>
                    <Card className="space-y-2 p-6">
                      <p className="font-semibold text-primary">
                        <Link href={`/services/${p.slug}`} className="hover:underline">{p.title}</Link>
                      </p>
                      <p className="text-secondary">{p.tagline}</p>
                      <p className="text-sm text-muted">{p.reason}</p>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-3">
            <h2 className="text-h2">Your scope draft</h2>
            <Textarea aria-label="Scope draft" readOnly rows={14} value={result.doc} />
            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" onClick={copy}>{copied ? 'Copied' : 'Copy scope draft'}</Button>
              <Link href="/contact"><Button>Send it to us</Button></Link>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
