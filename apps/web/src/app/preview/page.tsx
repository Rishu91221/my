'use client';

import { useCopy } from '@/lib/copy-context';

/**
 * Home page prototype. Served at /preview so the live homepage is untouched.
 *
 * PLACEHOLDER VALUES: every price, week count and ROI default below is an illustrative
 * number for demonstrating the interaction. Replace them with confirmed rates before
 * this page is published. The visible copy says "estimate" and "final quote after a call".
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Clock, Command, Search, Sparkles, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { cn } from '@/lib/utils';

/* ---------------------------------------------------------------------------
 * Data
 * ------------------------------------------------------------------------- */

const inr = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);

// PLACEHOLDER rates. Replace before publishing.
const bases = [
  { id: 'landing', label: 'Landing site', hint: 'One page that converts', price: 15000, weeks: 2 },
  { id: 'multi', label: 'Multi-page site', hint: 'Services, work, blog, team', price: 45000, weeks: 4 },
  { id: 'app', label: 'Web app', hint: 'Accounts, dashboards, workflows', price: 150000, weeks: 10 },
];

// PLACEHOLDER rates. Replace before publishing.
const addons = [
  { id: 'booking', label: 'Booking and calendar', price: 12000, weeks: 1 },
  { id: 'payments', label: 'Payments and deposits', price: 18000, weeks: 1 },
  { id: 'ai', label: 'AI assistant', price: 40000, weeks: 2 },
  { id: 'crm', label: 'CRM sync', price: 15000, weeks: 1 },
  { id: 'i18n', label: 'Multiple languages', price: 20000, weeks: 1 },
];

const demoScript: { from: 'ai' | 'user'; text: string }[] = [
  { from: 'ai', text: 'Hi, I’m the Nova guide. What would you like to build or fix?' },
  { from: 'user', text: 'Our bookings are manual. We lose clients on WhatsApp.' },
  { from: 'ai', text: 'Manual booking usually costs more than the software itself. Do you take deposits up front?' },
  { from: 'user', text: 'Yes, a 20% deposit.' },
  { from: 'ai', text: 'Here is a plan: online booking, deposit payment, and automatic WhatsApp confirmations. Typical timeline is three weeks. Shall I prepare a proposal?' },
];

const paletteItems = [
  { label: 'Start a project', href: '/contact', group: 'Action' },
  { label: 'Pricing', href: '/pricing', group: 'Page' },
  { label: 'Services', href: '/services', group: 'Page' },
  { label: 'Case studies', href: '/work', group: 'Page' },
  { label: 'Industries', href: '/industries', group: 'Page' },
  { label: 'Locations', href: '/locations', group: 'Page' },
  { label: 'Estimator tool', href: '/tools/estimator', group: 'Tool' },
  { label: 'Audit tool', href: '/tools/audit', group: 'Tool' },
  { label: 'FAQ', href: '/faq', group: 'Page' },
  { label: 'Team', href: '/team', group: 'Page' },
  { label: 'Blog', href: '/blog', group: 'Page' },
  { label: 'Careers', href: '/careers', group: 'Page' },
];

const steps = [
  { title: 'Understand', body: 'We map your customers, your current process, and the one number you want to move.' },
  { title: 'Design', body: 'You see working screens and a fixed-scope plan before a single line of production code is written.' },
  { title: 'Launch and grow', body: 'We ship in short cycles, measure what changes, and keep improving it with you.' },
];

const ctaClass =
  'inline-flex h-[52px] items-center justify-center gap-2 rounded-xl bg-brand-gradient px-8 text-base font-semibold text-on-brand shadow-md shadow-brand/25 ring-1 ring-inset ring-white/20 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-glow';

/* ---------------------------------------------------------------------------
 * Live demo: a guided conversation that plays on load and can be replayed.
 * ------------------------------------------------------------------------- */

function LiveDemo() {
  const copy = useCopy();
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (step >= demoScript.length) return;
    const wait = demoScript[step].from === 'ai' ? 1100 : 900;
    const t = window.setTimeout(() => setStep((s) => s + 1), wait);
    return () => window.clearTimeout(t);
  }, [step]);

  const visible = demoScript.slice(0, step);
  const typing = step < demoScript.length;

  return (
    <div className="overflow-hidden rounded-3xl border border-subtle bg-elevated/90 shadow-xl backdrop-blur-sm">
      <div className="flex items-center justify-between border-b border-subtle px-5 py-3">
        <div className="flex items-center gap-2 text-sm font-medium">
          <span className="h-2 w-2 rounded-full bg-brand-success-fill" aria-hidden />
          Nova guide
        </div>
        <button
          type="button"
          onClick={() => setStep(0)}
          className="text-xs text-muted transition-colors hover:text-primary"
        >
          Replay
        </button>
      </div>
      <div className="flex min-h-[340px] flex-col gap-3 p-5" aria-live="polite">
        {visible.map((m, i) => (
          <div
            key={i}
            className={cn(
              'max-w-[85%] animate-fade-up rounded-2xl px-4 py-2.5 text-sm leading-relaxed',
              m.from === 'ai' ? 'bg-surface text-primary' : 'ml-auto bg-brand-gradient text-on-brand',
            )}
          >
            {m.text}
          </div>
        ))}
        {typing && (
          <div className="flex gap-1.5 px-2 py-2" aria-label={copy.t('preview.guide-is-typing')}>
            <span className="h-2 w-2 animate-pulse rounded-full bg-muted" />
            <span className="h-2 w-2 animate-pulse rounded-full bg-muted [animation-delay:150ms]" />
            <span className="h-2 w-2 animate-pulse rounded-full bg-muted [animation-delay:300ms]" />
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * Command palette: Cmd/Ctrl+K, arrow keys, Enter to go, Escape to close.
 * ------------------------------------------------------------------------- */

function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const copy = useCopy();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const results = useMemo(
    () => paletteItems.filter((i) => i.label.toLowerCase().includes(query.trim().toLowerCase())),
    [query],
  );

  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
    }
  }, [open]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActive((a) => Math.min(a + 1, Math.max(results.length - 1, 0)));
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActive((a) => Math.max(a - 1, 0));
      }
      if (e.key === 'Enter' && results[active]) {
        router.push(results[active].href);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, results, active, onClose, router]);

  if (!open) return null;

  return (
    <div
      role="presentation"
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-start justify-center bg-black/40 p-4 pt-[15vh] backdrop-blur-sm"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={copy.t('preview.search-pages-and-tools')}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-subtle bg-elevated shadow-xl"
      >
        <div className="flex items-center gap-3 border-b border-subtle px-4">
          <Search className="h-4 w-4 text-muted" aria-hidden />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={copy.t('preview.search-pages-and-tools-2')}
            className="h-12 w-full bg-transparent text-sm text-primary outline-none placeholder:text-muted"
          />
        </div>
        <ul role="listbox" className="max-h-80 overflow-y-auto p-2">
          {results.map((r, i) => (
            <li key={r.href} role="option" aria-selected={i === active}>
              <Link
                href={r.href}
                onClick={onClose}
                className={cn(
                  'flex items-center justify-between rounded-xl px-3 py-2.5 text-sm transition-colors',
                  i === active ? 'bg-brand/10 text-primary' : 'text-secondary',
                )}
              >
                {r.label}
                <span className="text-xs text-muted">{r.group}</span>
              </Link>
            </li>
          ))}
          {results.length === 0 && (
            <li className="px-3 py-6 text-center text-sm text-muted">{copy.t('preview.no-matches-try-another')}</li>
          )}
        </ul>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * Pricing configurator: the estimate updates as the visitor chooses.
 * ------------------------------------------------------------------------- */

function PricingConfigurator() {
  const copy = useCopy();
  const [baseId, setBaseId] = useState('multi');
  const [picked, setPicked] = useState<Set<string>>(new Set(['booking']));

  const base = bases.find((b) => b.id === baseId) ?? bases[1];
  const chosen = addons.filter((a) => picked.has(a.id));
  const total = base.price + chosen.reduce((s, a) => s + a.price, 0);
  const weeks = base.weeks + chosen.reduce((s, a) => s + a.weeks, 0);

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-8">
        <div>
          <p className="mb-3 text-sm font-medium text-muted">1. What are you building?</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {bases.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBaseId(b.id)}
                aria-pressed={baseId === b.id}
                className={cn(
                  'rounded-2xl border p-4 text-left transition-all duration-200',
                  baseId === b.id
                    ? 'border-brand bg-brand/5 shadow-glow'
                    : 'border-subtle bg-elevated hover:border-brand/40',
                )}
              >
                <div className="font-semibold text-primary">{b.label}</div>
                <div className="mt-1 text-sm text-muted">{b.hint}</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-3 text-sm font-medium text-muted">2. Add what you need</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {addons.map((a) => {
              const on = picked.has(a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => toggle(a.id)}
                  aria-pressed={on}
                  className={cn(
                    'flex items-center justify-between rounded-2xl border p-4 text-left transition-all duration-200',
                    on ? 'border-brand bg-brand/5' : 'border-subtle bg-elevated hover:border-brand/40',
                  )}
                >
                  <span>
                    <span className="block font-medium text-primary">{a.label}</span>
                    <span className="text-sm text-muted">+{inr(a.price)}</span>
                  </span>
                  <span
                    className={cn(
                      'flex h-6 w-6 items-center justify-center rounded-full border transition-colors',
                      on ? 'border-brand bg-brand text-on-brand' : 'border-strong text-transparent',
                    )}
                    aria-hidden
                  >
                    <Check className="h-3.5 w-3.5" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <Card className="h-fit space-y-5 lg:sticky lg:top-24">
        <div>
          <p className="text-sm text-muted">{copy.t('preview.estimate')}</p>
          <p className="mt-1 font-display text-4xl text-primary" aria-live="polite">
            from {inr(total)}
          </p>
          <p className="mt-2 flex items-center gap-2 text-sm text-muted">
            <Clock className="h-4 w-4" aria-hidden /> About {weeks} weeks
          </p>
        </div>
        <ul className="space-y-2 border-t border-subtle pt-4 text-sm">
          <li className="flex justify-between text-secondary">
            <span>{base.label}</span>
            <span>{inr(base.price)}</span>
          </li>
          {chosen.map((a) => (
            <li key={a.id} className="flex justify-between text-secondary">
              <span>{a.label}</span>
              <span>{inr(a.price)}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">{copy.t('preview.final-quote-after-a')}</p>
        <Link href="/contact" className={cn(ctaClass, 'w-full')}>
          Get a proposal for this <ArrowRight className="h-4 w-4" />
        </Link>
      </Card>
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * ROI calculator: every assumption is editable and the result updates live.
 * ------------------------------------------------------------------------- */

function RoiCalculator() {
  const copy = useCopy();
  const [hours, setHours] = useState(10);
  const [rate, setRate] = useState(800);
  const [reduction, setReduction] = useState(60);

  const annual = hours * rate * (reduction / 100) * 52;
  const hoursBack = Math.round(hours * (reduction / 100) * 52);

  const sliderClass = 'w-full accent-[rgb(var(--brand-primary))]';

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="space-y-7">
        <label className="block">
          <span className="flex justify-between text-sm font-medium text-primary">
            Hours a week on the manual task <span className="text-brand">{hours} h</span>
          </span>
          <input type="range" min={1} max={40} value={hours} onChange={(e) => setHours(+e.target.value)} className={cn(sliderClass, 'mt-3')} />
        </label>
        <label className="block">
          <span className="flex justify-between text-sm font-medium text-primary">
            Loaded cost per hour <span className="text-brand">{inr(rate)}</span>
          </span>
          <input type="range" min={300} max={3000} step={100} value={rate} onChange={(e) => setRate(+e.target.value)} className={cn(sliderClass, 'mt-3')} />
        </label>
        <label className="block">
          <span className="flex justify-between text-sm font-medium text-primary">
            Share of work we automate <span className="text-brand">{reduction}%</span>
          </span>
          <input type="range" min={30} max={90} value={reduction} onChange={(e) => setReduction(+e.target.value)} className={cn(sliderClass, 'mt-3')} />
        </label>
        <p className="text-xs text-muted">
          Assumptions are yours to change. Typical automation share varies by project and is confirmed during the design phase.
        </p>
      </div>

      <Card className="flex flex-col justify-between gap-6">
        <div>
          <p className="flex items-center gap-2 text-sm text-muted">
            <TrendingUp className="h-4 w-4" aria-hidden /> Estimated yearly savings
          </p>
          <p className="mt-2 font-display text-5xl text-primary" aria-live="polite">{inr(annual)}</p>
        </div>
        <div className="grid grid-cols-2 gap-4 border-t border-subtle pt-5">
          <div>
            <p className="text-2xl font-semibold text-primary">{hoursBack.toLocaleString('en-IN')}</p>
            <p className="text-sm text-muted">{copy.t('preview.hours-returned-each-year')}</p>
          </div>
          <div>
            <p className="text-2xl font-semibold text-primary">{Math.round((reduction / 100) * hours)} h</p>
            <p className="text-sm text-muted">{copy.t('preview.saved-every-week')}</p>
          </div>
        </div>
      </Card>
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * Page
 * ------------------------------------------------------------------------- */

export default function PreviewHome() {
  const copy = useCopy();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const closePalette = useCallback(() => setPaletteOpen(false), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <main className="bg-base text-primary">
      <CommandPalette open={paletteOpen} onClose={closePalette} />

      {/* Hero: promise, action, live demo */}
      <section className="relative overflow-hidden bg-bg-mesh">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:py-28">
          <div className="space-y-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-subtle bg-elevated/80 px-3 py-1 text-sm text-secondary">
              <Sparkles className="h-4 w-4 text-brand" aria-hidden /> Software for businesses that move fast
            </span>
            <h1 className="text-h1">{copy.t('preview.software-that-turns-visitors')}</h1>
            <p className="max-w-xl text-lg leading-relaxed text-secondary">
              Describe your problem to our guide, watch a plan take shape, and book a call. The whole path takes under five minutes.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <Link href="/contact" className={ctaClass}>
                Start a project <ArrowRight className="h-4 w-4" />
              </Link>
              <a href="#pricing" className="inline-flex h-[52px] items-center rounded-xl border border-subtle px-6 font-semibold text-primary transition-colors hover:border-brand/50">
                See pricing
              </a>
            </div>
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center gap-2 text-sm text-muted transition-colors hover:text-primary"
            >
              <Command className="h-4 w-4" aria-hidden /> Search anything with
              <kbd className="rounded border border-subtle bg-elevated px-1.5 py-0.5 font-mono text-xs">{copy.t('preview.ctrl-k')}</kbd>
            </button>
          </div>
          <div id="demo" className="scroll-mt-28">
            <LiveDemo />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <p className="text-sm font-medium text-brand">{copy.t('preview.how-it-works')}</p>
        <h2 className="mt-3 text-h2">{copy.t('preview.three-steps-no-surprises')}</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {steps.map((s, i) => (
            <Card key={s.title} interactive className="space-y-4">
              <span className="font-mono text-sm text-brand">0{i + 1}</span>
              <h3 className="text-h3">{s.title}</h3>
              <p className="leading-relaxed text-secondary">{s.body}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Pricing configurator */}
      <section id="pricing" className="scroll-mt-28 border-y border-subtle bg-surface/60 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <p className="text-sm font-medium text-brand">{copy.t('preview.pricing')}</p>
          <h2 className="mt-3 text-h2">{copy.t('preview.build-your-own-estimate')}</h2>
          <p className="mt-3 max-w-2xl text-secondary">{copy.t('preview.choose-what-you-need')}</p>
          <div className="mt-10">
            <PricingConfigurator />
          </div>
        </div>
      </section>

      {/* ROI */}
      <section id="roi" className="scroll-mt-28 mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <p className="text-sm font-medium text-brand">{copy.t('preview.return')}</p>
        <h2 className="mt-3 text-h2">{copy.t('preview.what-would-automation-return')}</h2>
        <div className="mt-10">
          <RoiCalculator />
        </div>
      </section>

      {/* Final call to action */}
      <section className="mx-auto max-w-7xl px-4 pb-24 sm:px-6">
        <div className="relative overflow-hidden rounded-4xl bg-brand-gradient p-10 text-center text-on-brand shadow-xl sm:p-16">
          <h2 className="text-h2 text-on-brand">{copy.t('preview.ready-to-see-your')}</h2>
          <p className="mx-auto mt-4 max-w-xl text-on-brand/85">
            Tell us the problem. We will reply with a plan, a price range, and a time to talk.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Link href="/contact" className="inline-flex h-[52px] items-center gap-2 rounded-xl bg-white px-8 font-semibold text-[rgb(var(--brand-primary))] transition-transform hover:-translate-y-0.5">
              Start a project <ArrowRight className="h-4 w-4" />
            </Link>
            <Button variant="outline" size="lg" onClick={() => setPaletteOpen(true)} className="border-white/40 text-on-brand hover:bg-white/10 hover:border-white">
              Browse the site
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
}
