'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';

type ArchivedProject = {
  id: number;
  name: string;
  status: 'planning' | 'active' | 'on_hold' | 'done';
  dueDate: string | null;
  archivedAt: string;
};

/**
 * Archived projects are read-only everywhere on the server. This screen lists them and restores one
 * when a second factor is given. Restoring is the only change allowed here.
 */
export default function ProjectArchivePage() {
  const [rows, setRows] = useState<ArchivedProject[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [totp, setTotp] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setRows(await adminApi<ArchivedProject[]>('/admin/project-archive'));
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const unarchive = async (e: FormEvent) => {
    e.preventDefault();
    if (selectedId === null) return;
    setBusy(true);
    setMessage('');
    try {
      await adminApi(`/admin/projects/${selectedId}/unarchive`, { method: 'POST', body: { totpCode: totp } });
      setMessage('Project restored to the active list.');
      setSelectedId(null);
      setTotp('');
      await load();
    } catch (err) {
      setMessage(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-page py-10">
      <Link href="/admin/dashboard/projects" className="text-sm text-secondary hover:text-primary inline-flex items-center gap-2 mb-6">
        <ArrowLeft className="h-4 w-4" /> Projects
      </Link>
      <h1 className="text-h2 mb-2">Archived projects</h1>
      <p className="text-secondary mb-6">
        Archived projects are read-only. Restoring one needs a two-factor code and moves it back to the active list.
      </p>

      {loadError && <p className="text-sm text-red-600 mb-4">{loadError}</p>}
      {!rows && !loadError && <Loader2 className="h-5 w-5 animate-spin text-secondary" />}
      {rows && rows.length === 0 && <p className="text-secondary">No archived projects.</p>}

      {rows && rows.length > 0 && (
        <div className="grid lg:grid-cols-[1fr_320px] gap-8">
          <Card className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-secondary border-b border-subtle">
                <tr>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Status when archived</th>
                  <th className="px-4 py-3">Due</th>
                  <th className="px-4 py-3">Archived</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className="border-b border-subtle last:border-0">
                    <td className="px-4 py-3 font-medium">{p.name}</td>
                    <td className="px-4 py-3">
                      <Badge>{p.status.replace('_', ' ')}</Badge>
                    </td>
                    <td className="px-4 py-3">{formatDate(p.dueDate)}</td>
                    <td className="px-4 py-3">{formatDate(p.archivedAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant="secondary" onClick={() => setSelectedId(p.id)}>
                        Restore
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card className="p-6 h-fit">
            {selectedId === null ? (
              <p className="text-secondary">Choose a project to restore.</p>
            ) : (
              <form onSubmit={unarchive} className="space-y-4">
                <p className="text-sm">
                  Restore <strong>{rows.find((r) => r.id === selectedId)?.name}</strong> to the active list?
                </p>
                <div className="space-y-1">
                  <label htmlFor="archive-totp" className="text-sm font-medium">
                    Two-factor code
                  </label>
                  <Input
                    id="archive-totp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={totp}
                    onChange={(e) => setTotp(e.target.value)}
                  />
                </div>
                <div className="flex gap-3">
                  <Button type="submit" disabled={busy || totp.length < 6}>
                    Restore project
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => setSelectedId(null)}>
                    Cancel
                  </Button>
                </div>
              </form>
            )}
            {message && <p className="text-sm mt-4">{message}</p>}
          </Card>
        </div>
      )}
    </div>
  );
}
