'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';
import { LandingPageResults } from '@/components/marketing/LandingPageResults';

type Campaign = {
  id: number;
  name: string;
  channel: 'email' | 'sms' | 'whatsapp';
  status: string;
  audience: Condition[];
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  createdBy: string;
  createdAt: string;
};

type Condition = { field: string; op: Op; value: unknown };

type Op = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'in';

type Recipients = {
  eligible: number[];
  excluded: { noConsent: number; outsideAudience: number };
};

const OPS: Op[] = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains', 'in'];
const CHANNELS = ['email', 'sms', 'whatsapp'] as const;
const UTM_PATTERN = /^[a-z0-9_-]{1,64}$/i;

type Rule = { field: string; op: Op; value: string };

type Form = {
  name: string;
  channel: (typeof CHANNELS)[number];
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  rules: Rule[];
  totpCode: string;
};

const emptyForm = (): Form => ({
  name: '',
  channel: 'email',
  utmSource: '',
  utmMedium: 'email',
  utmCampaign: '',
  rules: [],
  totpCode: '',
});

/** Rule values are typed as text in the form. Numbers become numbers, "in" becomes a list. */
function toRuleValue(rule: Rule): unknown {
  if (rule.op === 'in') {
    return rule.value
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
  }
  if (['gt', 'gte', 'lt', 'lte'].includes(rule.op) && rule.value.trim() !== '' && !Number.isNaN(Number(rule.value))) {
    return Number(rule.value);
  }
  return rule.value.trim();
}

export default function CampaignsPage() {
  const [items, setItems] = useState<Campaign[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState<Form>(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [recipients, setRecipients] = useState<Recipients | null>(null);
  const [recipientsError, setRecipientsError] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setItems(await adminApi<Campaign[]>('/admin/marketing/campaigns'));
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const showRecipients = async (id: number) => {
    setSelectedId(id);
    setRecipients(null);
    setRecipientsError('');
    try {
      setRecipients(await adminApi<Recipients>(`/admin/marketing/campaigns/${id}/recipients`));
    } catch (err) {
      setRecipientsError(errorMessage(err));
    }
  };

  const updateRule = (i: number, patch: Partial<Rule>) =>
    setForm({ ...form, rules: form.rules.map((r, j) => (j === i ? { ...r, ...patch } : r)) });

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (form.name.trim().length < 2) return setFormError('Give the campaign a name of at least 2 characters.');
    for (const [label, value] of [
      ['UTM source', form.utmSource],
      ['UTM medium', form.utmMedium],
      ['UTM campaign', form.utmCampaign],
    ] as const) {
      if (!UTM_PATTERN.test(value.trim())) return setFormError(`${label}: use letters, digits, - or _ only.`);
    }
    if (form.rules.some((r) => !r.field.trim())) return setFormError('Every audience rule needs a field name.');
    if (!/^\d{6}$/.test(form.totpCode.trim())) return setFormError('Enter your 6-digit 2FA code to create a campaign.');

    setSaving(true);
    try {
      await adminApi('/admin/marketing/campaigns', {
        method: 'POST',
        body: {
          name: form.name.trim(),
          channel: form.channel,
          audience: form.rules.map((r) => ({ field: r.field.trim(), op: r.op, value: toRuleValue(r) })),
          utm: { source: form.utmSource.trim(), medium: form.utmMedium.trim(), campaign: form.utmCampaign.trim() },
          totpCode: form.totpCode.trim(),
        },
      });
      setForm(emptyForm());
      await load();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="container mx-auto px-4 py-10 md:py-14">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <h1 className="mt-2 text-3xl font-bold text-primary">Campaigns</h1>
          <p className="text-secondary">
            Campaigns send only to contacts with a current marketing consent for the channel. Select a campaign to see who is eligible.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => load()} aria-label="Refresh campaigns">
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Card className="p-6 h-fit">
          <h2 className="text-lg font-semibold text-primary mb-4">New campaign</h2>
          <form onSubmit={create} className="grid gap-4" noValidate>
            <Input aria-label="Campaign name" placeholder="Campaign name" maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <label className="grid gap-1 text-sm text-secondary">
              Channel
              <select
                aria-label="Channel"
                className="h-10 rounded-lg border border-subtle bg-surface px-3 text-primary"
                value={form.channel}
                onChange={(e) => setForm({ ...form, channel: e.target.value as Form['channel'] })}
              >
                {CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <fieldset className="grid gap-2">
              <legend className="text-sm text-secondary mb-1">Tracking (UTM)</legend>
              <Input aria-label="UTM source" placeholder="utm_source, e.g. newsletter" maxLength={64} value={form.utmSource} onChange={(e) => setForm({ ...form, utmSource: e.target.value })} />
              <Input aria-label="UTM medium" placeholder="utm_medium" maxLength={64} value={form.utmMedium} onChange={(e) => setForm({ ...form, utmMedium: e.target.value })} />
              <Input aria-label="UTM campaign" placeholder="utm_campaign" maxLength={64} value={form.utmCampaign} onChange={(e) => setForm({ ...form, utmCampaign: e.target.value })} />
            </fieldset>

            <fieldset className="grid gap-2">
              <legend className="text-sm text-secondary mb-1">Audience rules (all must match)</legend>
              {form.rules.map((r, i) => (
                <div key={i} className="grid grid-cols-[1fr_auto_1fr_auto] gap-2 items-center">
                  <Input aria-label={`Rule ${i + 1} field`} placeholder="field, e.g. lead.score" maxLength={100} value={r.field} onChange={(e) => updateRule(i, { field: e.target.value })} />
                  <select
                    aria-label={`Rule ${i + 1} operator`}
                    className="h-10 rounded-lg border border-subtle bg-surface px-2 text-primary"
                    value={r.op}
                    onChange={(e) => updateRule(i, { op: e.target.value as Op })}
                  >
                    {OPS.map((op) => (
                      <option key={op} value={op}>
                        {op}
                      </option>
                    ))}
                  </select>
                  <Input aria-label={`Rule ${i + 1} value`} placeholder={r.op === 'in' ? 'comma separated' : 'value'} value={r.value} onChange={(e) => updateRule(i, { value: e.target.value })} />
                  <Button type="button" size="sm" variant="outline" aria-label={`Remove rule ${i + 1}`} onClick={() => setForm({ ...form, rules: form.rules.filter((_, j) => j !== i) })}>
                    Remove
                  </Button>
                </div>
              ))}
              {form.rules.length < 10 && (
                <Button type="button" size="sm" variant="secondary" className="justify-self-start" onClick={() => setForm({ ...form, rules: [...form.rules, { field: '', op: 'eq', value: '' }] })}>
                  Add rule
                </Button>
              )}
            </fieldset>

            <Input aria-label="2FA code" placeholder="2FA code" inputMode="numeric" maxLength={20} value={form.totpCode} onChange={(e) => setForm({ ...form, totpCode: e.target.value.replace(/\D/g, '') })} />
            {formError && <p role="alert" className="text-sm text-brand-danger">{formError}</p>}
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Create campaign
            </Button>
          </form>
        </Card>

        <Card className="p-6">
          {loadError && <p role="alert" className="text-sm text-brand-danger">{loadError}</p>}
          {!items && !loadError && <p className="text-secondary">Loading…</p>}
          {items && items.length === 0 && <p className="text-secondary">No campaigns yet.</p>}

          <ul className="divide-y divide-subtle">
            {items?.map((c) => (
              <li key={c.id} className="py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-primary">{c.name}</p>
                    <p className="text-sm text-secondary">
                      {c.channel} · {c.audience.length} rule{c.audience.length === 1 ? '' : 's'} · utm {c.utmSource}/{c.utmMedium}/{c.utmCampaign}
                    </p>
                    <p className="text-xs text-secondary">
                      Created {formatDate(c.createdAt)} by {c.createdBy}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge>{c.status}</Badge>
                    <Button size="sm" variant="outline" onClick={() => showRecipients(c.id)}>
                      Recipients
                    </Button>
                  </div>
                </div>

                {selectedId === c.id && (
                  <div className="mt-3 rounded-lg border border-subtle p-3 text-sm">
                    {recipientsError && <p role="alert" className="text-brand-danger">{recipientsError}</p>}
                    {!recipients && !recipientsError && <p className="text-secondary">Checking consent…</p>}
                    {recipients && (
                      <ul className="grid gap-1 text-secondary">
                        <li>
                          <span className="font-medium text-primary">{recipients.eligible.length}</span> eligible contact{recipients.eligible.length === 1 ? '' : 's'}
                        </li>
                        <li>{recipients.excluded.noConsent} excluded for missing or withdrawn consent</li>
                        <li>{recipients.excluded.outsideAudience} excluded because they fall outside the audience rules</li>
                      </ul>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>

        <LandingPageResults />
      </div>
    </main>
  );
}
