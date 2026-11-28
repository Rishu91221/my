'use client';

import { useCopy } from '@/lib/copy-context';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Loader2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';

export default function AuditTool() {
  const copy = useCopy();
  const [url, setUrl] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [isBlocked, setIsBlocked] = useState(false);
  const [scores, setScores] = useState<{ performance: number; seo: number; accessibility: number } | null>(null);

  async function runAudit(e: React.FormEvent) {
    e.preventDefault();
    setStatus('loading');
    setErrorMessage('');
    setIsBlocked(false);
    setScores(null);

    let targetUrl = url;
    if (!targetUrl.startsWith('http')) {
      targetUrl = `https://${targetUrl}`;
    }

    try {
      const apiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(targetUrl)}&strategy=mobile&category=performance&category=seo&category=accessibility`;
      
      const res = await fetch(apiUrl);
      
      if (!res.ok) {
        // FIX: Cast errorData to 'any' so TypeScript allows reading .error
        const errorData = await res.json().catch(() => ({})) as any;
        const googleError = errorData.error?.message || '';
        
        if (googleError.includes('FAILED_DOCUMENT_REQUEST') || googleError.includes('ERRORED_DOCUMENT_REQUEST')) {
          setIsBlocked(true);
          throw new Error('This website has security (like Cloudflare) that blocks automated testing.');
        }
        
        throw new Error('Could not analyze this URL. Please make sure it is a valid, live website.');
      }

      // Cast data to 'any' as well
      const data = await res.json() as any;
      const categories = data.lighthouseResult.categories;

      setScores({
        performance: Math.round((categories.performance?.score || 0) * 100),
        seo: Math.round((categories.seo?.score || 0) * 100),
        accessibility: Math.round((categories.accessibility?.score || 0) * 100),
      });
      setStatus('success');
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to run audit. Please try again.');
      setStatus('error');
    }
  }

  function getScoreColor(score: number) {
    if (score >= 90) return 'text-brand-success';
    if (score >= 50) return 'text-brand-warning';
    return 'text-brand-danger';
  }

  function getScoreBg(score: number) {
    if (score >= 90) return 'bg-brand-success/10 border-brand-success/20';
    if (score >= 50) return 'bg-brand-warning/10 border-brand-warning/20';
    return 'bg-brand-danger/10 border-brand-danger/20';
  }

  return (
    <div className="container-page py-24 max-w-3xl">
      <div className="text-center mb-12">
        <Badge className="mb-4">100% Free Tool</Badge>
        <h1 className="text-h1 mb-4">{copy.t('tools.audit.website-audit')}</h1>
        <p className="text-lg text-secondary">
          Enter your website URL to see your real Google Lighthouse scores for Performance, SEO, and Accessibility.
        </p>
      </div>

      <Card className="p-8 bg-surface">
        <form onSubmit={runAudit} className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1">
            <Input
              type="text"
              placeholder={copy.t('tools.audit.yourwebsite-com')}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              required
              className="h-12"
              disabled={status === 'loading'}
            />
          </div>
          <Button type="submit" size="lg" disabled={status === 'loading'} className="h-12">
            {status === 'loading' ? (
              <><Loader2 className="h-5 w-5 animate-spin mr-2" /> Analyzing...</>
            ) : (
              'Run Free Scan'
            )}
          </Button>
        </form>

        {status === 'error' && (
          <div className="mt-6 p-6 bg-brand-danger/10 border border-brand-danger/20 rounded-xl flex flex-col items-start gap-4">
            <div className="flex items-start gap-3 text-brand-danger">
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
              <p className="text-sm font-medium">{errorMessage}</p>
            </div>
            
            {isBlocked && (
              <div className="w-full border-t border-brand-danger/20 pt-4 mt-2">
                <p className="text-sm text-secondary mb-3">
                  We can still run a manual scan using enterprise tools. Would you like us to send you a personalized report?
                </p>
                <Link href="/contact">
                  <Button variant="secondary" size="sm" className="w-full sm:w-auto">
                    Request Manual Audit <ArrowRight className="h-4 w-4 ml-2" />
                  </Button>
                </Link>
              </div>
            )}
          </div>
        )}

        {status === 'loading' && (
          <div className="mt-12 text-center text-secondary">
            <p className="animate-pulse">{copy.t('tools.audit.running-real-google-lighthouse')}</p>
          </div>
        )}

        {status === 'success' && scores && (
          <div className="mt-12 animate-fade-up">
            <h2 className="text-xl font-bold mb-6 text-center">Audit Results for <span className="text-brand">{url}</span></h2>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
              <div className={`p-6 rounded-2xl border text-center ${getScoreBg(scores.performance)}`}>
                <div className="text-sm font-bold text-muted uppercase tracking-wider mb-2">{copy.t('tools.audit.performance')}</div>
                <div className={`text-5xl font-bold ${getScoreColor(scores.performance)}`}>{scores.performance}</div>
                <div className="text-xs text-secondary mt-2">{copy.t('tools.audit.out-of-100')}</div>
              </div>

              <div className={`p-6 rounded-2xl border text-center ${getScoreBg(scores.seo)}`}>
                <div className="text-sm font-bold text-muted uppercase tracking-wider mb-2">{copy.t('tools.audit.seo')}</div>
                <div className={`text-5xl font-bold ${getScoreColor(scores.seo)}`}>{scores.seo}</div>
                <div className="text-xs text-secondary mt-2">{copy.t('tools.audit.out-of-100-2')}</div>
              </div>

              <div className={`p-6 rounded-2xl border text-center ${getScoreBg(scores.accessibility)}`}>
                <div className="text-sm font-bold text-muted uppercase tracking-wider mb-2">{copy.t('tools.audit.accessibility')}</div>
                <div className={`text-5xl font-bold ${getScoreColor(scores.accessibility)}`}>{scores.accessibility}</div>
                <div className="text-xs text-secondary mt-2">{copy.t('tools.audit.out-of-100-3')}</div>
              </div>
            </div>

            {scores.performance < 90 && (
              <div className="bg-brand/5 border border-brand/20 p-6 rounded-2xl text-center mb-8">
                <h3 className="font-bold text-lg mb-2 text-brand">{copy.t('tools.audit.your-site-is-losing')}</h3>
                <p className="text-sm text-secondary mb-4">
                  A performance score of {scores.performance} means your site is slow on mobile devices. 
                  Google penalizes slow sites, and users bounce before they even see your product.
                </p>
              </div>
            )}

            <div className="text-center">
              <p className="font-medium mb-4">{copy.t('tools.audit.want-us-to-fix')}</p>
              <Link href="/contact">
                <Button size="lg" className="w-full sm:w-auto">
                  Book a Free Consultation <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </Link>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
