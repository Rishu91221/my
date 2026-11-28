'use client';

import { useEffect, useState } from 'react';
import { adminApi } from '@/lib/admin-api';

type Template = { id: number; name: string; active: boolean };

/**
 * Download links for one quote: the quote PDF, and a proposal PDF built from an active template.
 * The downloads go to the same-origin API, so the admin session cookie is sent with them.
 */
export function QuoteDocuments({ quoteId }: { quoteId: number }) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templateId, setTemplateId] = useState('');

  useEffect(() => {
    adminApi<Template[]>('/admin/sales/proposal-templates')
      .then((rows) => setTemplates(rows.filter((t) => t.active)))
      .catch(() => setTemplates([]));
  }, []);

  return (
    <div className="flex w-full flex-wrap items-center gap-2 border-t border-subtle pt-3">
      <a
        href={`/api/v1/admin/sales/quotes/${quoteId}/pdf`}
        className="inline-flex h-9 items-center rounded-xl border border-subtle px-4 text-sm font-medium text-primary hover:border-brand/50"
      >
        Quote PDF
      </a>
      {templates.length > 0 && (
        <>
          <label htmlFor={`tpl-${quoteId}`} className="sr-only">Proposal template</label>
          <select
            id={`tpl-${quoteId}`}
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            className="h-9 rounded-lg border border-subtle bg-base/70 px-2 text-sm text-primary"
          >
            <option value="">Proposal template…</option>
            {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          {templateId ? (
            <a
              href={`/api/v1/admin/sales/quotes/${quoteId}/proposal.pdf?template=${encodeURIComponent(templateId)}`}
              className="inline-flex h-9 items-center rounded-xl border border-subtle px-4 text-sm font-medium text-primary hover:border-brand/50"
            >
              Proposal PDF
            </a>
          ) : null}
        </>
      )}
    </div>
  );
}
