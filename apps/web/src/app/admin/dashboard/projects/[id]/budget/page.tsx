'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage, formatInr } from '@/lib/admin-api';
import { EXPENSE_CATEGORIES, paiseToRupeesText, toPaise } from '@/lib/forms';

type Row = { category: string; budgetMinor: number; spentMinor: number; remainingMinor: number; percentUsed: number | null; overspent: boolean };
type Budget = { projectId: number; rows: Row[]; totalBudgetMinor: number; totalSpentMinor: number; totalRemainingMinor: number; overspent: boolean };
type Project = { id: number; name: string };

const LABELS: Record<string, string> = {
  software: 'Software', hosting: 'Hosting', contractors: 'Contractors', travel: 'Travel',
  office: 'Office', marketing: 'Marketing', bank_fees: 'Bank fees', other: 'Other',
};

export default function ProjectBudgetPage({ params }: { params: { id: string } }) {
  const projectId = Number(params.id);
  const [project, setProject] = useState<Project | null>(null);
  const [budget, setBudget] = useState<Budget | null>(null);
  /** Text the person types per category, in rupees. Saved as paise. */
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [totp, setTotp] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    const [p, b] = await Promise.all([
      adminApi<Project>(`/admin/projects/${projectId}`),
      adminApi<Budget>(`/admin/projects/${projectId}/budget`),
    ]);
    setProject(p);
    setBudget(b);
    const budgetFor = Object.fromEntries(b.rows.map((r) => [r.category, r.budgetMinor]));
    setDraft(Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, budgetFor[c] ? paiseToRupeesText(budgetFor[c]) : ''])));
  }

  useEffect(() => {
    load()
      .then(() => setError(''))
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const invalid = EXPENSE_CATEGORIES.filter((c) => toPaise(draft[c] ?? '') === null);

  async function save() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const lines = EXPENSE_CATEGORIES
        .map((c) => ({ category: c, amountMinor: toPaise(draft[c] ?? '') ?? 0 }))
        .filter((l) => l.amountMinor > 0);
      await adminApi(`/admin/projects/${projectId}/budget`, { method: 'PUT', body: { lines, totpCode: totp } });
      setTotp('');
      setNotice('Budget saved');
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  if (loading) return <main className="flex min-h-screen items-center justify-center"><Loader2 className="animate-spin text-secondary" aria-label="Loading budget" /></main>;
  if (!project || !budget) return <main className="p-8 text-secondary">{error || 'Budget not found.'}</main>;

  return (
    <main className="min-h-screen px-4 py-8 md:px-8">
      <header className="mx-auto mb-6 max-w-5xl space-y-1">
        <Link href={`/admin/dashboard/projects/${projectId}`} className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
          <ArrowLeft size={16} /> Back to board
        </Link>
        <h1 className="text-2xl font-bold text-primary">{project.name}: budget</h1>
        <p className="text-sm text-secondary">Spend is the expenses tagged to this project, grouped by category.</p>
      </header>

      <div className="mx-auto max-w-5xl space-y-6">
        {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-primary">{notice}</p>}

        <div className="grid gap-4 md:grid-cols-3">
          <Card><p className="text-xs text-secondary">Budget</p><p className="text-xl font-semibold text-primary">{formatInr(budget.totalBudgetMinor)}</p></Card>
          <Card><p className="text-xs text-secondary">Spent</p><p className="text-xl font-semibold text-primary">{formatInr(budget.totalSpentMinor)}</p></Card>
          <Card>
            <p className="text-xs text-secondary">Remaining</p>
            <p className={`text-xl font-semibold ${budget.totalRemainingMinor < 0 ? 'text-brand-danger' : 'text-primary'}`}>{formatInr(budget.totalRemainingMinor)}</p>
            {budget.overspent && <Badge className="mt-2 border-brand-danger/50 text-brand-danger">Over budget</Badge>}
          </Card>
        </div>

        <Card className="space-y-4">
          <h2 className="text-lg font-semibold text-primary">Budget by category</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-subtle text-left text-xs text-secondary">
                  <th scope="col" className="py-2 pr-3 font-semibold">Category</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Budget (₹)</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Spent</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Used</th>
                  <th scope="col" className="py-2 font-semibold">Remaining</th>
                </tr>
              </thead>
              <tbody>
                {EXPENSE_CATEGORIES.map((c) => {
                  const row = budget.rows.find((r) => r.category === c);
                  const ok = toPaise(draft[c] ?? '') !== null;
                  return (
                    <tr key={c} className="border-b border-subtle last:border-b-0 align-middle">
                      <th scope="row" className="py-2 pr-3 text-left font-medium text-primary">{LABELS[c]}</th>
                      <td className="py-2 pr-3">
                        <Input
                          aria-label={`${LABELS[c]} budget in rupees`}
                          inputMode="decimal"
                          placeholder="0"
                          className="h-9 w-32"
                          value={draft[c] ?? ''}
                          aria-invalid={!ok}
                          onChange={(e) => setDraft({ ...draft, [c]: e.target.value })}
                        />
                      </td>
                      <td className="py-2 pr-3 text-primary">{row ? formatInr(row.spentMinor) : '—'}</td>
                      <td className="py-2 pr-3">
                        {row && row.percentUsed !== null ? (
                          <div className="w-32" role="progressbar" aria-label={`${LABELS[c]} used`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, row.percentUsed)}>
                            <div className="h-2 rounded-full bg-surface">
                              <div className={`h-2 rounded-full ${row.overspent ? 'bg-brand-danger-fill' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, row.percentUsed)}%` }} />
                            </div>
                            <span className="text-xs text-secondary">{row.percentUsed}%</span>
                          </div>
                        ) : row ? <span className="text-xs text-brand-danger">No budget set</span> : <span className="text-secondary">—</span>}
                      </td>
                      <td className={`py-2 ${row && row.remainingMinor < 0 ? 'text-brand-danger' : 'text-primary'}`}>{row ? formatInr(row.remainingMinor) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-3 border-t border-subtle pt-4 md:flex-row md:items-end md:justify-between">
            <div>
              {invalid.length > 0 && <p className="text-sm text-brand-danger">Enter amounts in rupees, up to two decimals, for: {invalid.map((c) => LABELS[c]).join(', ')}.</p>}
              <p className="text-xs text-secondary">Saving replaces the whole budget. Changing a budget needs a 2FA code.</p>
            </div>
            <div className="flex items-center gap-2">
              <Input aria-label="2FA code" placeholder="2FA code" inputMode="numeric" maxLength={20} className="h-10 w-36" value={totp} onChange={(e) => setTotp(e.target.value)} />
              <Button disabled={busy || invalid.length > 0 || totp.trim().length < 6} onClick={save}>Save budget</Button>
            </div>
          </div>
        </Card>
      </div>
    </main>
  );
}
