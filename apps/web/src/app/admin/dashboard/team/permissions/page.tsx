'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { adminApi, errorMessage } from '@/lib/admin-api';

type Permission = 'message' | 'approve' | 'commercial';
type Cell = { permission: Permission; baseline: boolean; override: boolean | null; granted: boolean };
type Matrix = {
  permissions: Permission[];
  roles: { role: string; accounts: number; grants: Cell[] }[];
  viewing: string;
  unassignedAccounts: number;
  staff: { accounts: number; note: string };
  changeRoleAt: string;
};

const PERMISSION_LABEL: Record<Permission, string> = {
  message: 'Post in project conversations',
  approve: 'Approve milestones and deliverables',
  commercial: 'Accept or reject quotes',
};
const ROLE_LABEL: Record<string, string> = { owner: 'Owner', member: 'Member', viewer: 'Viewer' };

/**
 * Effective grants for each client role. Each permission can be allowed or denied for this tenant. A changed cell
 * shows its baseline and can be reset. Every change needs a fresh two-step code and is recorded in the audit log.
 */
export default function PermissionsPage() {
  const [data, setData] = useState<Matrix | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [totp, setTotp] = useState('');
  const [busyKey, setBusyKey] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await adminApi<Matrix>('/admin/permissions/matrix'));
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function change(role: string, permission: Permission, granted: boolean | null) {
    setError('');
    setNotice('');
    if (!/^\d{6}$/.test(totp.trim())) {
      setError('Enter your current two-step code first.');
      return;
    }
    const key = `${role}:${permission}`;
    setBusyKey(key);
    try {
      const next = await adminApi<Matrix>('/admin/permissions/grants', {
        method: 'PUT',
        body: { role, permission, granted, totpCode: totp.trim() },
      });
      setData(next);
      setNotice(granted === null ? 'Reset to the default.' : `${ROLE_LABEL[role] ?? role} ${granted ? 'may' : 'may not'} ${PERMISSION_LABEL[permission].toLowerCase()}.`);
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusyKey('');
  }

  return (
    <main className="min-h-screen px-4 py-8 md:px-8">
      <header className="mx-auto mb-8 flex max-w-6xl flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/admin/dashboard/team" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft size={16} /> Team
          </Link>
          <h1 className="text-2xl font-bold text-primary">Permissions</h1>
        </div>
        <Button variant="ghost" size="sm" onClick={load} disabled={loading} aria-label="Refresh">
          <RefreshCw size={16} />
        </Button>
      </header>

      <div className="mx-auto max-w-6xl space-y-6">
        {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-primary">{notice}</p>}

        {loading && !data ? (
          <Loader2 className="mx-auto animate-spin text-secondary" aria-label="Loading permissions" />
        ) : data ? (
          <>
            <Card className="space-y-3 p-5">
              <div className="max-w-xs space-y-2">
                <label htmlFor="totp" className="block text-sm font-medium text-primary">Two-step code</label>
                <Input
                  id="totp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="6-digit code"
                  value={totp}
                  onChange={(e) => setTotp(e.target.value)}
                />
              </div>
              <p className="text-sm text-secondary">
                {data.viewing} Changes need a current two-step code and take effect on each person&apos;s next request.
              </p>
            </Card>

            <Card className="overflow-x-auto p-0">
              <table className="w-full min-w-[720px] text-left text-sm">
                <caption className="sr-only">What each client role may do. Change a permission with its checkbox.</caption>
                <thead className="border-b border-subtle text-secondary">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">Permission</th>
                    {data.roles.map((r) => (
                      <th key={r.role} scope="col" className="px-4 py-3 font-medium">
                        {ROLE_LABEL[r.role] ?? r.role}
                        <span className="block text-xs font-normal">{r.accounts} account{r.accounts === 1 ? '' : 's'}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-subtle">
                  <tr>
                    <th scope="row" className="px-4 py-3 font-medium text-primary">View account</th>
                    {data.roles.map((r) => (
                      <td key={r.role} className="px-4 py-3"><Badge>Always allowed</Badge></td>
                    ))}
                  </tr>
                  {data.permissions.map((p) => (
                    <tr key={p}>
                      <th scope="row" className="px-4 py-3 font-medium text-primary">{PERMISSION_LABEL[p]}</th>
                      {data.roles.map((r) => {
                        const cell = r.grants.find((g) => g.permission === p);
                        if (!cell) return <td key={r.role} className="px-4 py-3" />;
                        const key = `${r.role}:${p}`;
                        const busy = busyKey === key;
                        return (
                          <td key={r.role} className="px-4 py-3 align-top">
                            <label className="flex items-center gap-2 text-primary">
                              <input
                                type="checkbox"
                                className="h-4 w-4 accent-brand"
                                checked={cell.granted}
                                disabled={busy || busyKey !== ''}
                                aria-label={`${ROLE_LABEL[r.role] ?? r.role}: ${PERMISSION_LABEL[p]}`}
                                onChange={() => change(r.role, p, !cell.granted)}
                              />
                              <span>{cell.granted ? 'Allowed' : 'Not allowed'}</span>
                              {busy && <Loader2 size={14} className="animate-spin text-secondary" aria-hidden="true" />}
                            </label>
                            {cell.override !== null && (
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-secondary">
                                <span>Changed from default ({cell.baseline ? 'allowed' : 'not allowed'})</span>
                                <button
                                  type="button"
                                  className="underline underline-offset-2 hover:text-primary disabled:opacity-50"
                                  disabled={busyKey !== ''}
                                  onClick={() => change(r.role, p, null)}
                                >
                                  Reset
                                </button>
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>

            <Card className="space-y-3 p-5">
              <h2 className="text-lg font-semibold text-primary">Change a person&apos;s role</h2>
              <p className="text-sm text-secondary">Roles are set on individual client logins with a two-step code.</p>
              <Link href={data.changeRoleAt} className="inline-flex text-sm font-medium text-primary underline underline-offset-4">
                Open client logins
              </Link>
              {data.unassignedAccounts > 0 && (
                <p className="text-sm text-brand-danger">
                  {data.unassignedAccounts} client login{data.unassignedAccounts === 1 ? ' has' : 's have'} a role that is not in the matrix. Check them on the client logins page.
                </p>
              )}
            </Card>

            <Card className="space-y-2 p-5">
              <h2 className="text-lg font-semibold text-primary">Staff access</h2>
              <p className="text-sm text-secondary">{data.staff.accounts} staff account{data.staff.accounts === 1 ? '' : 's'}. {data.staff.note}</p>
            </Card>
          </>
        ) : null}
      </div>
    </main>
  );
}
