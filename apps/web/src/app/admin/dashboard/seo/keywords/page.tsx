'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage } from '@/lib/admin-api';
import { SavedKeywords } from '@/components/seo/SavedKeywords';

const INTENTS = ['informational', 'commercial', 'transactional', 'navigational'] as const;
const PRIORITIES = ['high', 'medium', 'low'] as const;
const MAX_KEYWORDS = 100;

type Intent = (typeof INTENTS)[number];
type Priority = (typeof PRIORITIES)[number];
type Row = {
  keyword: string;
  normalized: string;
  targetPath: string | null;
  intent: Intent | null;
  priority: Priority;
  status: 'covered' | 'used_elsewhere' | 'missing' | 'target_page_missing';
  matchingPaths: string[];
  advice: string;
};
type Result = {
  summary: { covered: number; used_elsewhere: number; missing: number; target_page_missing: number; total: number };
  rows: Row[];
};

const STATUS_LABEL: Record<Row['status'], string> = {
  covered: 'Covered',
  used_elsewhere: 'On another page',
  missing: 'Missing',
  target_page_missing: 'Target page not found',
};

const EXAMPLE = [
  'web development company | /services/website-development | commercial | high',
  'react native app development | /services/mobile-application-development | commercial | medium',
  'what is a saas platform | /blog | informational | low',
].join('\n');

/**
 * One keyword per line: keyword | target path | intent | priority. Only the keyword is required.
 * Lines that do not parse are returned as errors, so nothing is silently dropped.
 */
function parseLines(text: string): { keywords: { keyword: string; targetPath?: string; intent?: Intent; priority?: Priority }[]; errors: string[] } {
  const keywords: { keyword: string; targetPath?: string; intent?: Intent; priority?: Priority }[] = [];
  const errors: string[] = [];
  text.split('\n').forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const [keyword = '', targetPath = '', intent = '', priority = ''] = line.split('|').map((p) => p.trim());
    if (keyword.length < 2 || keyword.length > 80) {
      errors.push(`Line ${i + 1}: keyword must be 2 to 80 characters`);
      return;
    }
    if (intent && !(INTENTS as readonly string[]).includes(intent)) {
      errors.push(`Line ${i + 1}: intent must be one of ${INTENTS.join(', ')}`);
      return;
    }
    if (priority && !(PRIORITIES as readonly string[]).includes(priority)) {
      errors.push(`Line ${i + 1}: priority must be high, medium or low`);
      return;
    }
    keywords.push({
      keyword,
      ...(targetPath ? { targetPath } : {}),
      ...(intent ? { intent: intent as Intent } : {}),
      ...(priority ? { priority: priority as Priority } : {}),
    });
  });
  return { keywords, errors };
}

export default function KeywordCoveragePage() {
  const [text, setText] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [useSaved, setUseSaved] = useState(false);

  async function check(e: FormEvent) {
    e.preventDefault();
    setError('');
    const parsed = parseLines(text);
    setErrors(parsed.errors);
    if (parsed.errors.length > 0) return;
    if (parsed.keywords.length === 0 && !useSaved) {
      setError('Add at least one keyword, or include the saved keywords.');
      return;
    }
    if (parsed.keywords.length > MAX_KEYWORDS) {
      setError(`Check up to ${MAX_KEYWORDS} keywords at a time.`);
      return;
    }
    setBusy(true);
    try {
      setResult(await adminApi<Result>('/admin/seo/keywords/check', { method: 'POST', body: { keywords: parsed.keywords, useSaved } }));
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  return (
    <main className="min-h-screen px-4 py-8 md:px-8">
      <header className="mx-auto mb-8 flex max-w-6xl flex-wrap items-center gap-4">
        <Link href="/admin/dashboard/seo" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
          <ArrowLeft size={16} /> SEO
        </Link>
        <h1 className="text-2xl font-bold text-primary">Keyword coverage</h1>
      </header>

      <div className="mx-auto max-w-6xl space-y-6">
        <Card className="p-5">
          <form onSubmit={check} className="space-y-4" noValidate>
            <div className="space-y-2">
              <label htmlFor="keywords" className="block text-sm font-medium text-primary">Target keywords</label>
              <p className="text-sm text-secondary">
                One per line: <code>keyword | target path | intent | priority</code>. Only the keyword is required. Intent is informational, commercial, transactional or navigational. Priority is high, medium or low.
              </p>
              <textarea
                id="keywords"
                rows={8}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={EXAMPLE}
                className="w-full rounded-lg border border-subtle bg-surface px-3 py-2 font-mono text-sm text-primary"
              />
            </div>
            {errors.length > 0 && (
              <ul role="alert" className="space-y-1 text-sm text-brand-danger">
                {errors.map((m) => <li key={m}>{m}</li>)}
              </ul>
            )}
            {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}
            <label className="flex items-center gap-2 text-sm text-primary">
              <input type="checkbox" className="h-4 w-4 accent-brand" checked={useSaved} onChange={(e) => setUseSaved(e.target.checked)} />
              Include saved keywords
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={busy}>
                {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null} Check coverage
              </Button>
              <Button type="button" variant="ghost" onClick={() => setText(EXAMPLE)}>Use example</Button>
            </div>
            <p className="text-xs text-secondary">Checks run against the live pages&apos; meta titles and descriptions. The list is not saved.</p>
          </form>
        </Card>

        <SavedKeywords />

        {result && (
          <Card className="space-y-4 p-5">
            <p className="text-sm text-secondary" role="status">
              {result.summary.total} keyword{result.summary.total === 1 ? '' : 's'}: {result.summary.covered} covered, {result.summary.used_elsewhere} on another page,{' '}
              {result.summary.missing} missing, {result.summary.target_page_missing} with no target page.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <caption className="sr-only">Keyword coverage results</caption>
                <thead className="border-b border-subtle text-secondary">
                  <tr>
                    <th scope="col" className="py-2 pr-4 font-medium">Keyword</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Target</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Intent</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Priority</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Status</th>
                    <th scope="col" className="py-2 font-medium">What to do</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-subtle">
                  {result.rows.map((r) => (
                    <tr key={`${r.normalized}-${r.targetPath ?? ''}`} className="align-top">
                      <td className="py-3 pr-4 font-medium text-primary">{r.keyword}</td>
                      <td className="py-3 pr-4 text-secondary">{r.targetPath ?? '—'}</td>
                      <td className="py-3 pr-4 text-secondary">{r.intent ?? '—'}</td>
                      <td className="py-3 pr-4 text-secondary">{r.priority}</td>
                      <td className="py-3 pr-4"><Badge>{STATUS_LABEL[r.status]}</Badge></td>
                      <td className="py-3 text-secondary">{r.advice}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </main>
  );
}
