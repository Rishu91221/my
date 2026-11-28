'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';

type Run = { lastRunAt: string; pushed: number; failed: number; lastError: string | null };

type SyncStatus = {
  provider: string;
  name: string;
  kind: 'crm' | 'collaboration';
  missingSettings: string[];
  optionalNotSet: string[];
  connected: boolean;
  targetKind: 'projectKey' | 'projectGid' | 'teamId' | 'listId' | null;
  target: string | null;
  ready: boolean;
  counts: { synced: number; retry: number; failed: number };
  lastSyncAt: string | null;
  lastRun: Run | null;
};

const TARGET_LABEL: Record<NonNullable<SyncStatus['targetKind']>, string> = {
  projectKey: 'Jira project key',
  projectGid: 'Asana project id',
  teamId: 'Linear team id',
  listId: 'Trello list id',
};

/** Trello uses an API key and token from the server environment, so it has no Connect button. */
const OAUTH_PROVIDERS = new Set(['hubspot', 'salesforce', 'zoho', 'jira', 'asana', 'linear']);

function Section({ title, items, children }: { title: string; items: SyncStatus[]; children: (s: SyncStatus) => ReactNode }) {
  return (
    <section aria-labelledby={`sync-${title}`} className="space-y-3">
      <h2 id={`sync-${title}`} className="text-lg font-semibold text-primary">{title}</h2>
      <div className="grid gap-3 md:grid-cols-2">{items.map((s) => <Card key={s.provider} className="space-y-3 p-4">{children(s)}</Card>)}</div>
    </section>
  );
}

export function ExternalSyncPanel() {
  const [items, setItems] = useState<SyncStatus[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      setItems(await adminApi<SyncStatus[]>('/admin/external-sync/status'));
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function connect(provider: string) {
    setBusy(provider);
    setError('');
    try {
      const { url } = await adminApi<{ url: string }>(`/admin/oauth/${provider}/start`);
      window.location.href = url;
    } catch (err) {
      setError(errorMessage(err));
      setBusy('');
    }
  }

  async function disconnect(provider: string, name: string) {
    const totpCode = window.prompt(`Enter your current authenticator code to disconnect ${name}.`);
    if (!totpCode) return;
    setBusy(provider);
    try {
      await adminApi(`/admin/oauth/${provider}/disconnect`, { method: 'POST', body: { totpCode: totpCode.trim() } });
      setNotice(`${name} disconnected.`);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy('');
  }

  async function saveTarget(s: SyncStatus) {
    const target = (drafts[s.provider] ?? '').trim();
    if (!target) return;
    setBusy(s.provider);
    try {
      await adminApi(`/admin/external-sync/${s.provider}/target`, { method: 'PUT', body: { target } });
      setNotice(`${s.name} target saved. Records will be created in the new place.`);
      setDrafts((d) => ({ ...d, [s.provider]: '' }));
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy('');
  }

  async function runNow(s: SyncStatus) {
    setBusy(s.provider);
    setError('');
    try {
      const r = await adminApi<Run & { skipped: number }>(`/admin/external-sync/${s.provider}/run`, { method: 'POST' });
      setNotice(`${s.name}: ${r.pushed} sent, ${r.failed} failed, ${r.skipped} waiting.${r.lastError ? ` Last error: ${r.lastError}` : ''}`);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy('');
  }

  const crm = items.filter((s) => s.kind === 'crm');
  const collab = items.filter((s) => s.kind === 'collaboration');

  const card = (s: SyncStatus) => (
    <>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold text-primary">{s.name}</h3>
        <span className={s.ready ? 'text-sm text-primary' : 'text-sm text-brand-warning'}>{s.ready ? 'Ready' : 'Not ready'}</span>
      </div>
      <p className="text-xs text-secondary">
        {OAUTH_PROVIDERS.has(s.provider) ? (s.connected ? 'Account connected' : 'Account not connected') : s.connected ? 'Credentials set on the server' : 'Credentials not set on the server'}
      </p>
      {s.missingSettings.length > 0 && <p className="text-xs text-secondary">Missing on the server: {s.missingSettings.join(', ')}</p>}
      {s.optionalNotSet.length > 0 && <p className="text-xs text-muted">Optional, not set: {s.optionalNotSet.join(', ')}</p>}
      <p className="text-xs text-secondary">
        Synced {s.counts.synced} · Waiting to retry {s.counts.retry} · Failed {s.counts.failed}
      </p>
      <p className="text-xs text-secondary">Last successful sync: {s.lastSyncAt ? formatDate(s.lastSyncAt) : 'never'}</p>
      {s.lastRun && (
        <p className="text-xs text-secondary">
          Last run {formatDate(s.lastRun.lastRunAt)}: {s.lastRun.pushed} sent, {s.lastRun.failed} failed.
          {s.lastRun.lastError ? ` Error: ${s.lastRun.lastError}` : ''}
        </p>
      )}

      {s.targetKind && (
        <div className="space-y-2">
          <p className="text-xs text-secondary">
            {TARGET_LABEL[s.targetKind]}: {s.target ?? 'not chosen yet'}
          </p>
          <div className="flex gap-2">
            <input
              aria-label={`New ${TARGET_LABEL[s.targetKind]}`}
              className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-primary"
              value={drafts[s.provider] ?? ''}
              onChange={(e) => setDrafts((d) => ({ ...d, [s.provider]: e.target.value }))}
              placeholder={TARGET_LABEL[s.targetKind]}
              maxLength={64}
            />
            <Button size="sm" variant="secondary" disabled={busy !== '' || !(drafts[s.provider] ?? '').trim()} onClick={() => saveTarget(s)}>
              Save target
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {OAUTH_PROVIDERS.has(s.provider) && !s.connected && (
          <Button size="sm" variant="secondary" disabled={busy !== ''} onClick={() => connect(s.provider)}>
            Connect {s.name}
          </Button>
        )}
        {OAUTH_PROVIDERS.has(s.provider) && s.connected && (
          <Button size="sm" variant="ghost" disabled={busy !== ''} onClick={() => disconnect(s.provider, s.name)}>
            Disconnect
          </Button>
        )}
        <Button size="sm" disabled={busy !== '' || !s.ready} onClick={() => runNow(s)}>
          {busy === s.provider ? 'Working…' : 'Sync now'}
        </Button>
      </div>
    </>
  );

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-primary">External sync</h2>
      <p className="text-secondary">
        Contacts and deals go to the connected CRM. Tasks and milestones go to the chosen board. Each record is sent again only when it changes or its
        retry time has passed. Failed records show the error here.
      </p>
      {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}
      {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
      <Section title="CRM" items={crm}>{card}</Section>
      <Section title="Project tools" items={collab}>{card}</Section>
    </div>
  );
}
