'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';
import { parsePaths } from '@/lib/seo-report';

type PageAudit = { path: string; status?: number; jsonLdBlocks?: number; problems?: string[]; error?: string };
type Report = {
  redirects: { active: number; total: number };
  brokenLinks: { path: string; statusCode: number | null; error: string | null; checkedAt: string }[];
  audits: PageAudit[];
};

export default function SeoReportPage() {
  const [pathsText, setPathsText] = useState('/\n/services\n/contact');
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const paths = parsePaths(pathsText);
      setReport(await adminApi<Report>(`/admin/seo-report?paths=${encodeURIComponent(paths.join(','))}`));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-page py-10">
      <Link href="/admin/dashboard/seo" className="text-sm text-secondary hover:text-primary inline-flex items-center gap-2 mb-6">
        <ArrowLeft className="h-4 w-4" /> SEO
      </Link>
      <h1 className="text-h2 mb-2">SEO report</h1>
      <p className="text-secondary mb-6">Checks the redirects, broken links and on-page structure of the pages you list.</p>

      <Card className="p-6 mb-8">
        <form onSubmit={run} className="space-y-4">
          <label htmlFor="paths" className="text-sm font-medium">Pages to audit (one path per line, up to 20)</label>
          <textarea
            id="paths"
            rows={5}
            className="w-full rounded-md border border-subtle px-3 py-2 text-sm"
            value={pathsText}
            onChange={(e) => setPathsText(e.target.value)}
          />
          <Button type="submit" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Run audit'}
          </Button>
        </form>
        {error && <p className="text-sm text-red-600 mt-4">{error}</p>}
      </Card>

      {report && (
        <div className="space-y-8">
          <div className="grid md:grid-cols-2 gap-6">
            <Card className="p-6">
              <h2 className="text-h3 mb-2">Redirects</h2>
              <p className="text-secondary">
                {report.redirects.active} active of {report.redirects.total} configured.
              </p>
            </Card>
            <Card className="p-6">
              <h2 className="text-h3 mb-2">Broken links</h2>
              <p className="text-secondary">{report.brokenLinks.length} recorded in the last link check.</p>
            </Card>
          </div>

          {report.brokenLinks.length > 0 && (
            <Card className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-secondary border-b border-subtle">
                  <tr>
                    <th className="px-4 py-3">Path</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Checked</th>
                  </tr>
                </thead>
                <tbody>
                  {report.brokenLinks.map((b) => (
                    <tr key={b.path} className="border-b border-subtle last:border-0">
                      <td className="px-4 py-3">{b.path}</td>
                      <td className="px-4 py-3">{b.statusCode ?? b.error ?? 'Failed'}</td>
                      <td className="px-4 py-3">{formatDate(b.checkedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}

          <div className="space-y-4">
            <h2 className="text-h3">Page audits</h2>
            {report.audits.map((a) => (
              <Card key={a.path} className="p-6">
                <div className="flex items-center gap-3 mb-3">
                  <span className="font-medium">{a.path}</span>
                  {a.status !== undefined && <Badge>HTTP {a.status}</Badge>}
                  {a.jsonLdBlocks !== undefined && <Badge>{a.jsonLdBlocks} structured data blocks</Badge>}
                </div>
                {a.error && <p className="text-sm text-red-600">{a.error}</p>}
                {a.problems && a.problems.length === 0 && <p className="text-sm text-secondary">No problems found.</p>}
                {a.problems && a.problems.length > 0 && (
                  <ul className="list-disc pl-5 text-sm space-y-1">
                    {a.problems.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                )}
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
