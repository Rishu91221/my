'use client';

import { useCopy } from '@/lib/copy-context';
import { SaveEnquiryForLater } from '@/components/marketing/SaveEnquiryForLater';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Card } from '@/components/ui/Card';
import { currentUtm, referralFromSearch } from '@/lib/utm';

export default function ContactPage() {
  const copy = useCopy();
  const [status, setStatus] = useState<'idle' | 'loading' | 'success'>('idle');
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);

  // Load Turnstile script on mount
  useEffect(() => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);

    // Define the callback function Turnstile calls when verification succeeds
    (window as any).onTurnstileSuccess = (token: string) => {
      setTurnstileToken(token);
    };

    return () => {
      document.head.removeChild(script);
    };
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    
    if (!turnstileToken) {
      alert('Please complete the security check.');
      return;
    }

    setStatus('loading');
    
    const formData = new FormData(e.currentTarget);
    const data = Object.fromEntries(formData);
    data.turnstileToken = turnstileToken; // Append token

    try {
      const res = await fetch('/api/v1/leads', {
        method: 'POST',
        // The API picks the tenant from this host, so the enquiry lands on the site the visitor used.
        headers: { 'Content-Type': 'application/json', 'x-forwarded-host': window.location.host },
        body: JSON.stringify({ ...data, utm: currentUtm(), referral: referralFromSearch(window.location.search) })
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({})) as any;
        throw new Error(errorData.error || 'Failed to send');
      }

      setStatus('success');
    } catch (error: any) {
      alert(error.message || 'Something went wrong. Please try again.');
      setStatus('idle');
    }
  }

  if (status === 'success') {
    return (
      <div className="container-page py-32 text-center max-w-lg">
        <div className="text-6xl mb-6">🎉</div>
        <h1 className="text-3xl font-bold mb-4">{copy.t('contact.received.title')}</h1>
        <p className="text-secondary mb-8">{copy.t('contact.received.text')}</p>
        <Button onClick={() => window.location.href = '/'}>{copy.t('contact.received.home')}</Button>
      </div>
    );
  }

  return (
    <div className="container-page py-24">
      <div className="grid lg:grid-cols-2 gap-16 max-w-6xl mx-auto">
        
        <div>
          <h1 className="text-h1 mb-6">{copy.t('contact.title')}</h1>
          <p className="text-lg text-secondary mb-10">{copy.t('contact.intro')}</p>
          <div className="space-y-6">
            <div>
              <div className="text-sm font-semibold text-primary mb-1">{copy.t('contact.email.label')}</div>
              <a href="mailto:hinovahorizon@gmail.com" className="text-secondary hover:text-brand">hinovahorizon@gmail.com</a>
            </div>
            <div>
              <div className="text-sm font-semibold text-primary mb-1">{copy.t('contact.location.label')}</div>
              <div className="text-secondary">{copy.t('contact.location.value')}</div>
            </div>
          </div>
        </div>

        <Card className="p-8">
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">{copy.t('contact.name.label')}</label>
                <Input name="name" required placeholder={copy.t('contact.name.placeholder')} />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Email</label>
                <Input name="email" type="email" required placeholder="john@company.com" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">{copy.t('contact.phone.label')}</label>
                <Input name="phone" type="tel" required placeholder="+91 98765 43210" minLength={10} />
              </div>
              <div className="space-y-2">
                <label htmlFor="budget" className="text-sm font-medium">{copy.t('contact.budget.label')}</label>
                <select id="budget" name="budget" aria-label={copy.t('contact.budget.label')} className="w-full h-11 rounded-xl border border-subtle bg-surface px-4 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20">
                  <option value="under-50k">{copy.t('contact.budget.under50k')}</option>
                  <option value="50k-1L">{copy.t('contact.budget.50kTo1L')}</option>
                  <option value="1L-3L">{copy.t('contact.budget.1LTo3L')}</option>
                  <option value="3L+">{copy.t('contact.budget.over3L')}</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">{copy.t('contact.details.label')}</label>
              <Textarea 
                name="message" 
                required 
                placeholder={copy.t('contact.details.placeholder')} 
                rows={5} 
                minLength={10}
              />
            </div>

            {/* Cloudflare Turnstile Widget */}
            <div 
              className="cf-turnstile" 
              data-sitekey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
              data-callback="onTurnstileSuccess"
            ></div>

            <SaveEnquiryForLater />

            <Button type="submit" size="lg" className="w-full" disabled={status === 'loading' || !turnstileToken}>
              {status === 'loading' ? 'Sending...' : 'Send Message'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
