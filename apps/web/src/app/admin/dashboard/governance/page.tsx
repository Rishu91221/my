'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage, formatInr } from '@/lib/admin-api';

type Project = { id: number; name: string; status: string };

type Risk = {
  id: number;
  title: string;
  likelihood: number;
  impact: number;
  score: number;
  level: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'mitigated' | 'closed';
  owner: string | null;
  mitigation: string | null;
};

type Change = {
  id: number;
  title: string;
  description: string | null;
  budgetImpactMinor: number;
  scopeImpact: string | null;
  status: 'requested' | 'approved' | 'rejected' | 'applied';
  requestedBy: string;
  decidedBy: string | null;
};

type Report = {
  projectId: number;
  generatedAt: string;
  percentComplete: number;
  openRisksByLevel: Record<'low' | 'medium' | 'high' | 'critical', number>;
  approvedBudgetImpactMinor: number;
  appliedChanges: number;
};

const RISK_STATUSES = ['open', 'mitigated', 'closed'] as const;
const LEVEL_ORDER = ['critical', 'high', 'medium', 'low'] as const;
const SCALE = [1, 2, 3, 4, 5];

const emptyRisk = () => ({ title: '', likelihood: 3, impact: 3, owner: '', mitigation: '' });
const emptyChange = () => ({ title: '', description: '', budgetRupees: '', scopeImpact: '' });

/** Rupees typed by a person become whole paise. Returns null when the text is not a usable amount. */
function rupeesToPaise(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '') return 0;
  if (!/^-?\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  return Math.round(Number(trimmed) * 100);
}

export default function GovernancePage() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [risks, setRisks] = useState<Risk[]>([]);
  const [changes, setChanges] = useState<Change[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [totp, setTotp] = useState('');

  const [riskForm, setRiskForm] = useState(emptyRisk);
  const [riskError, setRiskError] = useState('');
  const [changeForm, setChangeForm] = useState(emptyChange);
  const [changeError, setChangeError] = useState('');

  const loadProject = useCallback(async (id: number) => {
    setLoadError('');
    try {
      const [r, c, rep] = await Promise.all([
        adminApi<Risk[]>(`/admin/projects/${id}/risks`),
        adminApi<Change[]>(`/admin/projects/${id}/changes`),
        adminApi<Report>(`/admin/projects/${id}/report`),
      ]);
      setRisks(r);
      setChanges(c);
      setReport(rep);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    adminApi<Project[]>('/admin/projects')
      .then((list) => {
        setProjects(list);
        if (list.length > 0) setProjectId(list[0].id);
      })
      .catch((err) => setLoadError(errorMessage(err)));
  }, []);

  useEffect(() => {
    if (projectId !== null) loadProject(projectId);
  }, [projectId, loadProject]);

  const reload = () => (projectId !== null ? loadProject(projectId) : undefined);

  const addRisk = async (e: FormEvent) => {
    e.preventDefault();
    setRiskError('');
    if (projectId === null) return;
    if (riskForm.title.trim().length < 2) return setRiskError('Describe the risk in at least 2 characters.');
    setBusy(true);
    try {
      await adminApi(`/admin/projects/${projectId}/risks`, {
        method: 'POST',
        body: {
          title: riskForm.title.trim(),
          likelihood: riskForm.likelihood,
          impact: riskForm.impact,
          owner: riskForm.owner.trim() || undefined,
          mitigation: riskForm.mitigation.trim() || undefined,
        },
      });
      setRiskForm(emptyRisk());
      await reload();
    } catch (err) {
      setRiskError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const setRiskStatus = async (id: number, status: string) => {
    setActionError('');
    setBusy(true);
    try {
      await adminApi(`/admin/risks/${id}/status`, { method: 'POST', body: { status } });
      await reload();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const requestChange = async (e: FormEvent) => {
    e.preventDefault();
    setChangeError('');
    if (projectId === null) return;
    if (changeForm.title.trim().length < 2) return setChangeError('Give the change a title of at least 2 characters.');
    const paise = rupeesToPaise(changeForm.budgetRupees);
    if (paise === null) return setChangeError('Budget impact must be an amount in rupees, for example 25000 or -4500.50.');
    setBusy(true);
    try {
      await adminApi(`/admin/projects/${projectId}/changes`, {
        method: 'POST',
        body: {
          title: changeForm.title.trim(),
          description: changeForm.description.trim() || undefined,
          budgetImpactMinor: paise,
          scopeImpact: changeForm.scopeImpact.trim() || undefined,
        },
      });
      setChangeForm(emptyChange());
      await reload();
    } catch (err) {
      setChangeError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const requireTotp = () => {
    if (!/^\d{6}$/.test(totp.trim())) {
      setActionError('Enter your 6-digit 2FA code first.');
      return null;
    }
    return totp.trim();
  };

  const decide = async (id: number, approve: boolean) => {
    setActionError('');
    const code = requireTotp();
    if (!code) return;
    setBusy(true);
    try {
      await adminApi(`/admin/changes/${id}/decision`, { method: 'POST', body: { approve, totpCode: code } });
      setTotp('');
      await reload();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const apply = async (id: number) => {
    setActionError('');
    const code = requireTotp();
    if (!code) return;
    setBusy(true);
    try {
      await adminApi(`/admin/changes/${id}/apply`, { method: 'POST', body: { totpCode: code } });
      setTotp('');
      await reload();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const sortedRisks = [...risks].sort((a, b) => b.score - a.score);

  return (
    <main className="container mx-auto px-4 py-10 md:py-14">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <h1 className="mt-2 text-3xl font-bold text-primary">Project governance</h1>
          <p className="text-secondary">Risk register, change requests and the completion report for each project.</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            aria-label="Project"
            className="h-10 rounded-lg border border-subtle bg-surface px-3 text-primary"
            value={projectId ?? ''}
            onChange={(e) => setProjectId(Number(e.target.value))}
            disabled={!projects || projects.length === 0}
          >
            {projects?.map((p) => (
              <option key={p.id} value={p.id}>
                #{p.id} {p.name}
              </option>
            ))}
          </select>
          <Button variant="secondary" size="sm" onClick={reload} aria-label="Refresh governance">
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      {loadError && <p role="alert" className="mb-6 text-sm text-brand-danger">{loadError}</p>}
      {projects && projects.length === 0 && <p className="text-secondary">No projects yet. Projects appear here once a quote is accepted.</p>}

      {projectId !== null && (
        <>
          <Card className="p-6 mb-8">
            <h2 className="text-lg font-semibold text-primary mb-4">Completion report</h2>
            {!report && !loadError && <p className="text-secondary">Loading…</p>}
            {report && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-sm">
                <div>
                  <p className="text-secondary">Tasks complete</p>
                  <p className="text-2xl font-semibold text-primary">{report.percentComplete}%</p>
                </div>
                <div>
                  <p className="text-secondary">Open risks</p>
                  <p className="flex flex-wrap gap-2 mt-1">
                    {LEVEL_ORDER.map((lvl) => (
                      <Badge key={lvl}>
                        {lvl} {report.openRisksByLevel[lvl]}
                      </Badge>
                    ))}
                  </p>
                </div>
                <div>
                  <p className="text-secondary">Approved budget change</p>
                  <p className="text-2xl font-semibold text-primary">{formatInr(report.approvedBudgetImpactMinor)}</p>
                </div>
                <div>
                  <p className="text-secondary">Applied changes</p>
                  <p className="text-2xl font-semibold text-primary">{report.appliedChanges}</p>
                </div>
              </div>
            )}
          </Card>

          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <div className="grid gap-8 h-fit">
              <Card className="p-6">
                <h2 className="text-lg font-semibold text-primary mb-4">Add risk</h2>
                <form onSubmit={addRisk} className="grid gap-4" noValidate>
                  <Input aria-label="Risk title" placeholder="What could go wrong" maxLength={200} value={riskForm.title} onChange={(e) => setRiskForm({ ...riskForm, title: e.target.value })} />
                  <div className="grid grid-cols-2 gap-4">
                    <label className="grid gap-1 text-sm text-secondary">
                      Likelihood (1 to 5)
                      <select aria-label="Likelihood" className="h-10 rounded-lg border border-subtle bg-surface px-3 text-primary" value={riskForm.likelihood} onChange={(e) => setRiskForm({ ...riskForm, likelihood: Number(e.target.value) })}>
                        {SCALE.map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </label>
                    <label className="grid gap-1 text-sm text-secondary">
                      Impact (1 to 5)
                      <select aria-label="Impact" className="h-10 rounded-lg border border-subtle bg-surface px-3 text-primary" value={riskForm.impact} onChange={(e) => setRiskForm({ ...riskForm, impact: Number(e.target.value) })}>
                        {SCALE.map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </label>
                  </div>
                  <Input aria-label="Risk owner" placeholder="Owner (optional)" maxLength={80} value={riskForm.owner} onChange={(e) => setRiskForm({ ...riskForm, owner: e.target.value })} />
                  <Textarea aria-label="Mitigation" placeholder="Mitigation (optional)" maxLength={2000} value={riskForm.mitigation} onChange={(e) => setRiskForm({ ...riskForm, mitigation: e.target.value })} />
                  {riskError && <p role="alert" className="text-sm text-brand-danger">{riskError}</p>}
                  <Button type="submit" disabled={busy || projectId === null}>
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />} Add risk
                  </Button>
                </form>
              </Card>

              <Card className="p-6">
                <h2 className="text-lg font-semibold text-primary mb-4">Request a change</h2>
                <form onSubmit={requestChange} className="grid gap-4" noValidate>
                  <Input aria-label="Change title" placeholder="Change title" maxLength={200} value={changeForm.title} onChange={(e) => setChangeForm({ ...changeForm, title: e.target.value })} />
                  <Input aria-label="Budget impact in rupees" inputMode="decimal" placeholder="Budget impact ₹ (negative to reduce)" value={changeForm.budgetRupees} onChange={(e) => setChangeForm({ ...changeForm, budgetRupees: e.target.value })} />
                  <Textarea aria-label="Change description" placeholder="Description (optional)" maxLength={4000} value={changeForm.description} onChange={(e) => setChangeForm({ ...changeForm, description: e.target.value })} />
                  <Textarea aria-label="Scope impact" placeholder="Scope impact (optional)" maxLength={2000} value={changeForm.scopeImpact} onChange={(e) => setChangeForm({ ...changeForm, scopeImpact: e.target.value })} />
                  {changeError && <p role="alert" className="text-sm text-brand-danger">{changeError}</p>}
                  <Button type="submit" disabled={busy || projectId === null}>
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />} Submit change request
                  </Button>
                </form>
              </Card>
            </div>

            <div className="grid gap-8">
              <Card className="p-6">
                <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
                  <h2 className="text-lg font-semibold text-primary">Risk register</h2>
                  <Input className="max-w-[12rem]" aria-label="2FA code" placeholder="2FA code" inputMode="numeric" maxLength={20} value={totp} onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))} />
                </div>
                {actionError && <p role="alert" className="mb-4 text-sm text-brand-danger">{actionError}</p>}
                {sortedRisks.length === 0 && <p className="text-secondary">No risks recorded for this project.</p>}
                <ul className="divide-y divide-subtle">
                  {sortedRisks.map((r) => (
                    <li key={r.id} className="py-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium text-primary">{r.title}</p>
                          <p className="text-sm text-secondary">
                            Likelihood {r.likelihood} × impact {r.impact} · owner {r.owner || 'unassigned'}
                          </p>
                          {r.mitigation && <p className="text-sm text-secondary mt-1">{r.mitigation}</p>}
                        </div>
                        <div className="flex gap-2">
                          <Badge>{r.level}</Badge>
                          <Badge>{r.status}</Badge>
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {RISK_STATUSES.filter((s) => s !== r.status).map((s) => (
                          <Button key={s} size="sm" variant="outline" disabled={busy} onClick={() => setRiskStatus(r.id, s)}>
                            Mark {s}
                          </Button>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card className="p-6">
                <h2 className="text-lg font-semibold text-primary mb-4">Change requests</h2>
                <p className="text-sm text-secondary mb-4">Approving and applying a change needs the 2FA code above. The approver must be someone other than the requester.</p>
                {changes.length === 0 && <p className="text-secondary">No change requests for this project.</p>}
                <ul className="divide-y divide-subtle">
                  {changes.map((c) => (
                    <li key={c.id} className="py-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium text-primary">{c.title}</p>
                          <p className="text-sm text-secondary">
                            {formatInr(c.budgetImpactMinor)} · requested by {c.requestedBy}
                            {c.decidedBy ? ` · decided by ${c.decidedBy}` : ''}
                          </p>
                          {c.scopeImpact && <p className="text-sm text-secondary mt-1">Scope: {c.scopeImpact}</p>}
                        </div>
                        <Badge>{c.status}</Badge>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {c.status === 'requested' && (
                          <>
                            <Button size="sm" disabled={busy} onClick={() => decide(c.id, true)}>Approve</Button>
                            <Button size="sm" variant="outline" disabled={busy} onClick={() => decide(c.id, false)}>Reject</Button>
                          </>
                        )}
                        {c.status === 'approved' && (
                          <Button size="sm" disabled={busy} onClick={() => apply(c.id)}>Apply to project</Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
