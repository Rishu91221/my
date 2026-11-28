'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Badge } from '@/components/ui/Badge';
import { adminApi, downloadCsv, errorMessage, formatDate, formatInr } from '@/lib/admin-api';
import { QuoteDocuments } from '@/components/admin/QuoteDocuments';

type Tab = 'quotes' | 'invoices' | 'expenses' | 'profitability';

type Quote = { id: number; number: string; status: string; contactName: string; totalMinor: number; discountBp: number; approvedBy: string | null; createdAt: string };
type Invoice = { id: number; number: string; status: string; contactName: string; totalMinor: number; paidMinor: number; outstandingMinor: number; dueAt: string | null };
type Payment = { id: number; kind: string; amountMinor: number; method: string | null; reference: string | null; createdAt: string };
type InvoiceDetail = Invoice & { payments: Payment[] };
type Expense = { id: number; expenseDate: string; category: string; vendor: string | null; amountMinor: number; projectName: string | null; note: string | null };
type Profit = { months: { month: string; revenueMinor: number; expenseMinor: number; netMinor: number; marginPct: number | null }[]; totals: { revenueMinor: number; expenseMinor: number; netMinor: number } };

const TODAY = new Date().toISOString().slice(0, 10);
const CATEGORIES = ['software', 'hosting', 'contractors', 'travel', 'office', 'marketing', 'bank_fees', 'other'];
const toPaise = (rupees: string) => Math.round(Number(rupees || 0) * 100);

export default function SalesPage() {
  const [tab, setTab] = useState<Tab>('quotes');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    setError('');
  }, []);
  const fail = useCallback((err: unknown) => {
    setError(errorMessage(err));
    setNotice('');
  }, []);

  return (
    <main className="min-h-screen px-4 py-8 md:px-8">
      <header className="mx-auto mb-6 flex max-w-7xl flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft size={16} /> Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-primary">Sales and finance</h1>
        </div>
        <nav aria-label="Sales sections" className="flex flex-wrap gap-2">
          {(['quotes', 'invoices', 'expenses', 'profitability'] as Tab[]).map((t) => (
            <Button key={t} size="sm" variant={tab === t ? 'primary' : 'secondary'} onClick={() => setTab(t)} aria-pressed={tab === t}>
              {t[0].toUpperCase() + t.slice(1)}
            </Button>
          ))}
        </nav>
      </header>

      <div className="mx-auto max-w-7xl space-y-6">
        {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-primary">{notice}</p>}
        {busy && <Loader2 className="animate-spin text-secondary" aria-label="Working" />}

        {tab === 'quotes' && <QuotesTab setBusy={setBusy} flash={flash} fail={fail} />}
        {tab === 'invoices' && <InvoicesTab setBusy={setBusy} flash={flash} fail={fail} />}
        {tab === 'expenses' && <ExpensesTab setBusy={setBusy} flash={flash} fail={fail} />}
        {tab === 'profitability' && <ProfitabilityTab fail={fail} />}
      </div>
    </main>
  );
}

type Helpers = { setBusy: (b: boolean) => void; flash: (m: string) => void; fail: (e: unknown) => void };

/** Runs a write, shows the outcome, and reloads the caller's data. */
function useAct({ setBusy, flash, fail }: Helpers) {
  return useCallback(
    async (fn: () => Promise<unknown>, success: string, reload: () => Promise<void>) => {
      setBusy(true);
      try {
        await fn();
        flash(success);
        await reload();
      } catch (err) {
        fail(err);
      }
      setBusy(false);
    },
    [setBusy, flash, fail],
  );
}

/* ---------- Quotes ---------- */

function QuotesTab(h: Helpers) {
  const act = useAct(h);
  const [rows, setRows] = useState<Quote[]>([]);
  const [status, setStatus] = useState('');
  const [items, setItems] = useState([{ description: '', quantity: '1', unit: '' }]);
  const [form, setForm] = useState({ contactId: '', discountPct: '0', taxPct: '18', validDays: '30', notes: '' });
  const [decide, setDecide] = useState<{ id: number; kind: 'accept' | 'reject' | 'discount'; totp: string; note: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await adminApi<Quote[]>(`/admin/sales/quotes${status ? `?status=${status}` : ''}`));
    } catch (err) {
      h.fail(err);
    }
  }, [status, h.fail]);

  useEffect(() => {
    load();
  }, [load]);

  const subtotalMinor = items.reduce((s, i) => s + toPaise(i.unit) * Math.max(0, Math.round(Number(i.quantity) || 0)), 0);

  return (
    <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
      <section className="space-y-3" aria-label="Quotes">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-primary">Quotes</h2>
          <select aria-label="Filter quotes" className="h-10 rounded-lg border border-subtle bg-base/70 px-2 text-primary" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All</option>
            {['draft', 'pending_approval', 'sent', 'accepted', 'rejected'].map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
          </select>
        </div>

        {rows.length === 0 && <p className="text-sm text-secondary">No quotes here.</p>}
        {rows.map((q) => (
          <Card key={q.id} className="space-y-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-medium text-primary">{q.number} · {q.contactName}</p>
                <p className="text-xs text-secondary">{formatInr(q.totalMinor)} incl. tax · {formatDate(q.createdAt)}{q.discountBp > 0 ? ` · ${q.discountBp / 100}% discount` : ''}</p>
              </div>
              <Badge>{q.status.replace('_', ' ')}</Badge>
            </div>
            <div className="flex flex-wrap gap-2">
              {q.status === 'pending_approval' && (
                <Button size="sm" variant="outline" onClick={() => setDecide({ id: q.id, kind: 'discount', totp: '', note: '' })}>Approve discount</Button>
              )}
              {(q.status === 'draft' || q.status === 'sent') && (
                <Button size="sm" variant="secondary" onClick={() => act(() => adminApi(`/admin/sales/quotes/${q.id}/send`, { method: 'POST' }), 'Quote sent', load)}>Send</Button>
              )}
              {q.status === 'sent' && (
                <>
                  <Button size="sm" variant="outline" onClick={() => setDecide({ id: q.id, kind: 'accept', totp: '', note: '' })}>Record acceptance</Button>
                  <Button size="sm" variant="ghost" onClick={() => setDecide({ id: q.id, kind: 'reject', totp: '', note: '' })}>Record rejection</Button>
                </>
              )}
              {q.status === 'accepted' && (
                <Button size="sm" onClick={() => act(() => adminApi(`/admin/sales/quotes/${q.id}/invoice`, { method: 'POST' }), 'Invoice created', load)}>Create invoice</Button>
              )}
            </div>
            <QuoteDocuments quoteId={q.id} />
            {decide?.id === q.id && (
              <div className="space-y-2 rounded-xl border border-subtle p-3">
                {decide.kind !== 'discount' && (
                  <Textarea aria-label="Note" placeholder={decide.kind === 'accept' ? 'How the client confirmed (email, call, signed copy)' : 'Why the client declined'} maxLength={500} value={decide.note} onChange={(e) => setDecide({ ...decide, note: e.target.value })} />
                )}
                <Input aria-label="2FA code" placeholder="2FA code" inputMode="numeric" maxLength={20} value={decide.totp} onChange={(e) => setDecide({ ...decide, totp: e.target.value })} />
                <div className="flex gap-2">
                  <Button size="sm" disabled={decide.kind !== 'reject' && decide.totp.length < 6}
                    onClick={() => {
                      const { kind, totp, note } = decide;
                      const path = kind === 'discount' ? 'approve-discount' : kind === 'accept' ? 'accept' : 'reject';
                      // Reject needs no 2FA code. Accept and discount approval both commit the business, so they do.
                      const body =
                        kind === 'reject' ? { note: note || undefined }
                        : kind === 'accept' ? { totpCode: totp, note: note || undefined }
                        : { totpCode: totp };
                      act(() => adminApi(`/admin/sales/quotes/${q.id}/${path}`, { method: 'POST', body }), 'Saved', async () => { setDecide(null); await load(); });
                    }}>
                    Confirm
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setDecide(null)}>Cancel</Button>
                </div>
              </div>
            )}
          </Card>
        ))}
      </section>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold text-primary">New quote</h2>
        <Input aria-label="Contact ID" placeholder="Contact ID" inputMode="numeric" value={form.contactId} onChange={(e) => setForm({ ...form, contactId: e.target.value.replace(/\D/g, '') })} />
        {items.map((it, i) => (
          <div key={i} className="grid grid-cols-[1fr_4rem_6rem_auto] gap-2">
            <Input aria-label={`Item ${i + 1} description`} placeholder="Description" maxLength={300} value={it.description} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
            <Input aria-label={`Item ${i + 1} quantity`} inputMode="numeric" placeholder="Qty" value={it.quantity} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />
            <Input aria-label={`Item ${i + 1} unit price in rupees`} inputMode="decimal" placeholder="₹ each" value={it.unit} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)))} />
            <button className="text-sm text-brand-danger disabled:opacity-40" disabled={items.length === 1} onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label={`Remove item ${i + 1}`}>✕</button>
          </div>
        ))}
        <Button variant="ghost" size="sm" onClick={() => setItems([...items, { description: '', quantity: '1', unit: '' }])}>Add item</Button>
        <div className="grid grid-cols-3 gap-2">
          <Input aria-label="Discount percent" inputMode="decimal" placeholder="Discount %" value={form.discountPct} onChange={(e) => setForm({ ...form, discountPct: e.target.value })} />
          <Input aria-label="Tax percent" inputMode="decimal" placeholder="Tax %" value={form.taxPct} onChange={(e) => setForm({ ...form, taxPct: e.target.value })} />
          <Input aria-label="Valid for days" inputMode="numeric" placeholder="Valid days" value={form.validDays} onChange={(e) => setForm({ ...form, validDays: e.target.value })} />
        </div>
        <Textarea aria-label="Quote notes" placeholder="Notes for the client (optional)" maxLength={2000} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        <p className="text-sm text-secondary">Subtotal before discount and tax: {formatInr(subtotalMinor)}. Discounts above 10% need a second admin to approve.</p>
        <Button className="w-full" disabled={!form.contactId || items.some((i) => !i.description || toPaise(i.unit) <= 0)}
          onClick={() => act(async () => {
            await adminApi('/admin/sales/quotes', {
              method: 'POST',
              body: {
                contactId: Number(form.contactId),
                items: items.map((i) => ({ description: i.description, quantity: Math.max(1, Math.round(Number(i.quantity) || 1)), unitPriceMinor: toPaise(i.unit) })),
                discountBp: Math.round(Number(form.discountPct || 0) * 100),
                taxBp: Math.round(Number(form.taxPct || 0) * 100),
                validDays: Number(form.validDays) || undefined,
                notes: form.notes || undefined,
              },
            });
            setItems([{ description: '', quantity: '1', unit: '' }]);
            setForm({ contactId: '', discountPct: '0', taxPct: '18', validDays: '30', notes: '' });
          }, 'Quote created', load)}>
          Create quote
        </Button>
      </Card>
    </div>
  );
}

/* ---------- Invoices ---------- */

function InvoicesTab(h: Helpers) {
  const act = useAct(h);
  const [rows, setRows] = useState<Invoice[]>([]);
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState<InvoiceDetail | null>(null);
  const [money, setMoney] = useState({ kind: '' as '' | 'payment' | 'refund' | 'void', amount: '', method: '', reference: '', reason: '', totp: '' });

  const load = useCallback(async () => {
    try {
      setRows(await adminApi<Invoice[]>(`/admin/sales/invoices${status ? `?status=${status}` : ''}`));
    } catch (err) {
      h.fail(err);
    }
  }, [status, h.fail]);

  useEffect(() => {
    load();
  }, [load]);

  async function openInvoice(id: number) {
    try {
      setOpen(await adminApi<InvoiceDetail>(`/admin/sales/invoices/${id}`));
      setMoney({ kind: '', amount: '', method: '', reference: '', reason: '', totp: '' });
    } catch (err) {
      h.fail(err);
    }
  }

  async function reloadOpen() {
    await load();
    if (open) await openInvoice(open.id);
  }

  function submitMoney() {
    if (!open || !money.kind) return;
    const amountMinor = toPaise(money.amount);
    const paths = { payment: 'payments', refund: 'refunds', void: 'void' } as const;
    const kind = money.kind;
    const body =
      kind === 'payment'
        ? { amountMinor, method: money.method || undefined, reference: money.reference || undefined, totpCode: money.totp }
        : kind === 'refund'
          ? { amountMinor, reason: money.reason, totpCode: money.totp }
          : { totpCode: money.totp };
    act(() => adminApi(`/admin/sales/invoices/${open.id}/${paths[kind]}`, { method: 'POST', body }), `${kind[0].toUpperCase() + kind.slice(1)} recorded`, reloadOpen);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <section className="space-y-3" aria-label="Invoices">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-primary">Invoices</h2>
          <div className="flex gap-2">
            <select aria-label="Filter invoices" className="h-10 rounded-lg border border-subtle bg-base/70 px-2 text-primary" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All</option>
              <option value="open">Open</option>
              <option value="paid">Paid</option>
              <option value="void">Void</option>
            </select>
            <Button variant="secondary" size="sm" onClick={async () => {
              try {
                const r = await adminApi<{ filename: string; csv: string }>('/admin/finance/export?name=invoices');
                downloadCsv(r.filename, r.csv);
              } catch (err) {
                h.fail(err);
              }
            }}>Export CSV</Button>
          </div>
        </div>
        {rows.length === 0 && <p className="text-sm text-secondary">No invoices here.</p>}
        {rows.map((i) => (
          <button key={i.id} onClick={() => openInvoice(i.id)} aria-current={open?.id === i.id ? 'true' : undefined}
            className={`w-full rounded-2xl border p-4 text-left ${open?.id === i.id ? 'border-brand bg-brand/5' : 'border-subtle hover:border-strong'}`}>
            <div className="flex items-center justify-between gap-3">
              <p className="font-medium text-primary">{i.number} · {i.contactName}</p>
              <Badge>{i.status}</Badge>
            </div>
            <p className="text-xs text-secondary">Total {formatInr(i.totalMinor)} · paid {formatInr(i.paidMinor)} · outstanding {formatInr(i.outstandingMinor)} · due {formatDate(i.dueAt)}</p>
          </button>
        ))}
      </section>

      <Card className="space-y-4">
        {!open ? <p className="text-sm text-secondary">Select an invoice to record payments or refunds.</p> : (
          <>
            <div>
              <p className="text-lg font-semibold text-primary">{open.number}</p>
              <p className="text-sm text-secondary">{open.contactName} · balance {formatInr(open.outstandingMinor)}</p>
              <a href={`/api/v1/admin/sales/invoices/${open.id}/pdf`} className="mt-2 inline-flex h-9 items-center rounded-xl border border-subtle px-4 text-sm font-medium text-primary hover:border-brand/50">Invoice PDF</a>
            </div>
            <ul className="space-y-1 text-sm">
              {open.payments.map((p) => (
                <li key={p.id} className="flex justify-between text-secondary">
                  <span>{formatDate(p.createdAt)} · {p.kind}{p.method ? ` · ${p.method}` : ''}</span>
                  <span className={p.kind === 'refund' ? 'text-brand-danger' : 'text-primary'}>{p.kind === 'refund' ? '−' : ''}{formatInr(p.amountMinor)}</span>
                </li>
              ))}
              {open.payments.length === 0 && <li className="text-secondary">No payments yet.</li>}
            </ul>

            {open.status === 'open' && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setMoney({ ...money, kind: 'payment' })}>Record payment</Button>
                <Button size="sm" variant="secondary" onClick={() => setMoney({ ...money, kind: 'refund' })}>Record refund</Button>
                <Button size="sm" variant="ghost" onClick={() => setMoney({ ...money, kind: 'void' })}>Void invoice</Button>
              </div>
            )}

            {money.kind && (
              <div className="space-y-2 rounded-xl border border-subtle p-3">
                <p className="text-sm font-medium text-primary">{money.kind === 'void' ? 'Void this invoice' : `Record ${money.kind}`}</p>
                {money.kind !== 'void' && <Input aria-label="Amount in rupees" inputMode="decimal" placeholder="Amount ₹" value={money.amount} onChange={(e) => setMoney({ ...money, amount: e.target.value })} />}
                {money.kind === 'payment' && (
                  <div className="grid grid-cols-2 gap-2">
                    <Input aria-label="Method" placeholder="Method (bank, UPI…)" maxLength={40} value={money.method} onChange={(e) => setMoney({ ...money, method: e.target.value })} />
                    <Input aria-label="Reference" placeholder="Reference" maxLength={120} value={money.reference} onChange={(e) => setMoney({ ...money, reference: e.target.value })} />
                  </div>
                )}
                {money.kind === 'refund' && <Input aria-label="Reason" placeholder="Reason (at least 3 characters)" maxLength={300} value={money.reason} onChange={(e) => setMoney({ ...money, reason: e.target.value })} />}
                <Input aria-label="2FA code" placeholder="2FA code" inputMode="numeric" maxLength={20} value={money.totp} onChange={(e) => setMoney({ ...money, totp: e.target.value })} />
                <p className="text-xs text-secondary">Money movements need a fresh 2FA code.</p>
                <div className="flex gap-2">
                  <Button size="sm" disabled={money.totp.length < 6 || (money.kind !== 'void' && toPaise(money.amount) <= 0)} onClick={submitMoney}>Confirm</Button>
                  <Button size="sm" variant="ghost" onClick={() => setMoney({ ...money, kind: '' })}>Cancel</Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}

/* ---------- Expenses ---------- */

function ExpensesTab(h: Helpers) {
  const act = useAct(h);
  const [rows, setRows] = useState<Expense[]>([]);
  const [form, setForm] = useState({ expenseDate: TODAY, category: 'software', vendor: '', amount: '', note: '', projectId: '' });

  const load = useCallback(async () => {
    try {
      setRows(await adminApi<Expense[]>('/admin/finance/expenses'));
    } catch (err) {
      h.fail(err);
    }
  }, [h]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
      <Card className="space-y-3">
        <h2 className="text-lg font-semibold text-primary">Log expense</h2>
        <Input aria-label="Date" type="date" max={TODAY} value={form.expenseDate} onChange={(e) => setForm({ ...form, expenseDate: e.target.value })} />
        <select aria-label="Category" className="h-12 w-full rounded-xl border border-subtle bg-base/70 px-3 text-primary" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace('_', ' ')}</option>)}
        </select>
        <Input aria-label="Vendor" placeholder="Vendor (optional)" maxLength={120} value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} />
        <Input aria-label="Amount in rupees" inputMode="decimal" placeholder="Amount ₹" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        <Input aria-label="Project ID (optional)" inputMode="numeric" placeholder="Project ID (optional)" value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value.replace(/\D/g, '') })} />
        <Textarea aria-label="Note" placeholder="Note (optional)" maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        <Button className="w-full" disabled={toPaise(form.amount) <= 0}
          onClick={() => act(async () => {
            await adminApi('/admin/finance/expenses', {
              method: 'POST',
              body: {
                expenseDate: form.expenseDate,
                category: form.category,
                vendor: form.vendor || undefined,
                amountMinor: toPaise(form.amount),
                projectId: form.projectId ? Number(form.projectId) : undefined,
                note: form.note || undefined,
              },
            });
            setForm({ ...form, vendor: '', amount: '', note: '', projectId: '' });
          }, 'Expense recorded', load)}>
          Save expense
        </Button>
      </Card>

      <section className="space-y-3" aria-label="Recent expenses">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-primary">Recent expenses</h2>
          <Button variant="secondary" size="sm" onClick={async () => {
            try {
              const r = await adminApi<{ filename: string; csv: string }>('/admin/finance/export?name=expenses');
              downloadCsv(r.filename, r.csv);
            } catch (err) {
              h.fail(err);
            }
          }}>Export CSV</Button>
        </div>
        <div className="overflow-x-auto rounded-3xl border border-subtle">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface/60 text-xs uppercase tracking-wide text-secondary">
              <tr><th className="p-3">Date</th><th className="p-3">Category</th><th className="p-3">Vendor</th><th className="p-3">Project</th><th className="p-3 text-right">Amount</th></tr>
            </thead>
            <tbody>
              {rows.slice(0, 100).map((r) => (
                <tr key={r.id} className="border-t border-subtle">
                  <td className="p-3 text-secondary">{formatDate(r.expenseDate)}</td>
                  <td className="p-3 text-primary">{r.category.replace('_', ' ')}</td>
                  <td className="p-3 text-secondary">{r.vendor ?? '—'}</td>
                  <td className="p-3 text-secondary">{r.projectName ?? '—'}</td>
                  <td className="p-3 text-right text-primary">{formatInr(r.amountMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="p-4 text-sm text-secondary">No expenses recorded yet.</p>}
        </div>
      </section>
    </div>
  );
}

/* ---------- Profitability ---------- */

function ProfitabilityTab({ fail }: { fail: (e: unknown) => void }) {
  const [data, setData] = useState<Profit | null>(null);
  const [months, setMonths] = useState('12');

  useEffect(() => {
    adminApi<Profit>(`/admin/finance/profitability?months=${months}`).then(setData).catch(fail);
  }, [months, fail]);

  return (
    <section className="space-y-4" aria-label="Profitability">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-primary">Profitability</h2>
        <div className="flex gap-2">
          <select aria-label="Months" className="h-10 rounded-lg border border-subtle bg-base/70 px-2 text-primary" value={months} onChange={(e) => setMonths(e.target.value)}>
            {['3', '6', '12', '24'].map((m) => <option key={m} value={m}>Last {m} months</option>)}
          </select>
          <Button variant="secondary" size="sm" onClick={async () => {
            try {
              const r = await adminApi<{ filename: string; csv: string }>('/admin/finance/export?name=profitability');
              downloadCsv(r.filename, r.csv);
            } catch (err) {
              fail(err);
            }
          }}>Export CSV</Button>
        </div>
      </div>

      {!data ? <Loader2 className="animate-spin text-secondary" aria-label="Loading" /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="p-5"><p className="text-xs uppercase tracking-wide text-secondary">Revenue</p><p className="mt-2 text-2xl font-bold text-primary">{formatInr(data.totals.revenueMinor)}</p></Card>
            <Card className="p-5"><p className="text-xs uppercase tracking-wide text-secondary">Expenses</p><p className="mt-2 text-2xl font-bold text-primary">{formatInr(data.totals.expenseMinor)}</p></Card>
            <Card className="p-5"><p className="text-xs uppercase tracking-wide text-secondary">Net</p><p className={`mt-2 text-2xl font-bold ${data.totals.netMinor < 0 ? 'text-brand-danger' : 'text-primary'}`}>{formatInr(data.totals.netMinor)}</p></Card>
          </div>
          <div className="overflow-x-auto rounded-3xl border border-subtle">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface/60 text-xs uppercase tracking-wide text-secondary">
                <tr><th className="p-3">Month</th><th className="p-3 text-right">Revenue</th><th className="p-3 text-right">Expenses</th><th className="p-3 text-right">Net</th><th className="p-3 text-right">Margin</th></tr>
              </thead>
              <tbody>
                {data.months.map((m) => (
                  <tr key={m.month} className="border-t border-subtle">
                    <td className="p-3 text-primary">{m.month}</td>
                    <td className="p-3 text-right text-secondary">{formatInr(m.revenueMinor)}</td>
                    <td className="p-3 text-right text-secondary">{formatInr(m.expenseMinor)}</td>
                    <td className={`p-3 text-right ${m.netMinor < 0 ? 'text-brand-danger' : 'text-primary'}`}>{formatInr(m.netMinor)}</td>
                    <td className="p-3 text-right text-secondary">{m.marginPct === null ? '—' : `${m.marginPct}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-secondary">Revenue is cash collected less refunds, by payment date (Indian time). Expenses are by expense date.</p>
        </>
      )}
      <Link href="/admin/dashboard/analytics" className="text-sm text-brand hover:underline">Executive overview →</Link>
    </section>
  );
}
