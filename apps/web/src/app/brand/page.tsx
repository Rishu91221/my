import { serverCopy } from '@/lib/site-copy';
import type { Metadata } from 'next';
import Link from 'next/link';
import { BrandMark } from '@/components/brand/BrandMark';
import { BRAND_ICONS } from '@/components/brand/icons';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DEFAULT_PALETTE } from '@/lib/theme';
import { DURATION_MS, EASE_STANDARD, STAGGER } from '@/lib/motion';

export const metadata: Metadata = {
  title: 'Brand',
  description: 'The Nova Horizon brand: logo, colour, type, motion, iconography and the component library.',
};

const COMPONENTS = [
  { name: 'Button', note: 'Primary, secondary, outline, ghost and danger, in three sizes.' },
  { name: 'Badge', note: 'Short labels and status markers.' },
  { name: 'Card', note: 'The surface for grouped content.' },
  { name: 'Input and Textarea', note: 'Form fields with visible labels and focus rings.' },
  { name: 'Skeleton', note: 'Loading placeholders that keep the layout still.' },
  { name: 'EmptyState and ErrorState', note: 'What people see when there is nothing yet, or when something fails.' },
  { name: 'ConfirmDialog', note: 'Confirms destructive actions before they run.' },
  { name: 'BrandMark', note: 'The logo mark in small, medium and large sizes.' },
  { name: 'MotionReveal', note: 'Reveals content on scroll. Respects reduced motion.' },
];

const STATES = [
  { name: 'Loading', rule: 'Show a skeleton with the final layout. Never a blank page.' },
  { name: 'Empty', rule: 'Say what is missing and what to do next.' },
  { name: 'Error', rule: 'Say what went wrong in plain words, and offer a way forward.' },
  { name: 'Success', rule: 'Confirm the result in place, with the next step.' },
];

export default async function BrandPage() {
  const copy = await serverCopy();
  const tokens = Object.keys(DEFAULT_PALETTE.light);
  return (
    <div className="container-page space-y-20 py-24 md:py-28">
      <header className="max-w-3xl space-y-6">
        <Badge>{copy.t('brand.brand')}</Badge>
        <h1 className="text-h1">{copy.t('brand.the-nova-horizon-brand')}</h1>
        <p className="text-lg text-secondary">
          The logo, colour, type, motion, icons and components that every Nova Horizon product and page is built from.
          The full written rules are in the brand guidelines document in the repository.
        </p>
      </header>

      <section aria-labelledby="logo" className="space-y-6">
        <h2 id="logo" className="text-h2">{copy.t('brand.logo-and-mark')}</h2>
        <div className="grid gap-6 md:grid-cols-3">
          {(['sm', 'md', 'lg'] as const).map((size) => (
            <Card key={size} className="flex flex-col items-center gap-4 p-8">
              <BrandMark size={size} />
              <p className="text-sm text-muted">{size === 'sm' ? 'Small, 24 px' : size === 'md' ? 'Medium, 32 px (default)' : 'Large, 40 px'}</p>
            </Card>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <a href="/logo.svg" download><Button variant="outline">{copy.t('brand.download-logo-svg')}</Button></a>
          <a href="/logo.png" download><Button variant="outline">{copy.t('brand.download-logo-png')}</Button></a>
          <a href="/icon.svg" download><Button variant="outline">{copy.t('brand.download-favicon-svg')}</Button></a>
        </div>
        <p className="text-sm text-muted">{copy.t('brand.keep-clear-space-of')}</p>
      </section>

      <section aria-labelledby="colour" className="space-y-6">
        <h2 id="colour" className="text-h2">{copy.t('brand.colour')}</h2>
        <p className="text-secondary">{copy.t('brand.values-come-from-the')}</p>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tokens.map((t) => (
            <li key={t} className="overflow-hidden rounded-2xl border border-subtle bg-elevated">
              <div className="flex h-20">
                <div className="flex-1" style={{ background: DEFAULT_PALETTE.light[t] }} aria-hidden />
                <div className="flex-1" style={{ background: DEFAULT_PALETTE.dark[t] }} aria-hidden />
              </div>
              <div className="space-y-1 p-4 text-sm">
                <p className="font-semibold text-primary">{t}</p>
                <p className="text-muted">Light {DEFAULT_PALETTE.light[t]} · Dark {DEFAULT_PALETTE.dark[t]}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="type" className="space-y-6">
        <h2 id="type" className="text-h2">{copy.t('brand.typography')}</h2>
        <Card className="space-y-4 p-8">
          <p className="text-5xl font-semibold text-primary">{copy.t('brand.build-the-future-on')}</p>
          <p className="font-display text-4xl italic text-primary">{copy.t('brand.revenue-engines-built-to')}</p>
          <p className="text-secondary">{copy.t('brand.body-text-is-inter')}</p>
        </Card>
      </section>

      <section aria-labelledby="motion" className="space-y-6">
        <h2 id="motion" className="text-h2">{copy.t('brand.motion')}</h2>
        <p className="text-secondary">
          Motion explains change; it never delays the content. Every animation has a reduced-motion alternative.
          Reveals stagger by {STAGGER.step} ms per item, up to {STAGGER.max} ms.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="space-y-3 p-6">
            <h3 className="font-semibold text-primary">{copy.t('brand.durations')}</h3>
            <ul className="space-y-1 text-secondary">
              {Object.entries(DURATION_MS).map(([name, ms]) => (
                <li key={name}>{name}: {ms} ms</li>
              ))}
            </ul>
          </Card>
          <Card className="space-y-3 p-6">
            <h3 className="font-semibold text-primary">{copy.t('brand.easing')}</h3>
            <p className="text-secondary">Standard: cubic-bezier({EASE_STANDARD.join(', ')})</p>
          </Card>
        </div>
      </section>

      <section aria-labelledby="icons" className="space-y-6">
        <h2 id="icons" className="text-h2">{copy.t('brand.iconography')}</h2>
        <p className="text-secondary">
          Six Nova Horizon marks sit alongside the standard icon library. They share one stroke weight and one grid, so
          they can be used together on any page.
        </p>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {BRAND_ICONS.map(({ name, use, Icon }) => (
            <li key={name}>
              <Card className="flex items-center gap-4 p-6">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand/10 text-brand">
                  <Icon className="h-6 w-6" />
                </span>
                <div>
                  <p className="font-semibold text-primary">{name}</p>
                  <p className="text-sm text-muted">{use}</p>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="components" className="space-y-6">
        <h2 id="components" className="text-h2">{copy.t('brand.component-library')}</h2>
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {COMPONENTS.map((c) => (
            <li key={c.name}>
              <Card className="h-full space-y-2 p-6">
                <p className="font-semibold text-primary">{c.name}</p>
                <p className="text-sm text-secondary">{c.note}</p>
              </Card>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3">
          <Button>{copy.t('brand.primary')}</Button>
          <Button variant="secondary">{copy.t('brand.secondary')}</Button>
          <Button variant="outline">{copy.t('brand.outline')}</Button>
          <Button variant="ghost">{copy.t('brand.ghost')}</Button>
          <Button variant="danger">{copy.t('brand.danger')}</Button>
        </div>
      </section>

      <section aria-labelledby="states" className="space-y-6">
        <h2 id="states" className="text-h2">{copy.t('brand.states')}</h2>
        <ul className="grid gap-4 md:grid-cols-2">
          {STATES.map((s) => (
            <li key={s.name}>
              <Card className="space-y-2 p-6">
                <p className="font-semibold text-primary">{s.name}</p>
                <p className="text-sm text-secondary">{s.rule}</p>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="accessibility" className="space-y-4">
        <h2 id="accessibility" className="text-h2">{copy.t('brand.accessibility')}</h2>
        <p className="text-secondary">
          The target is WCAG 2.2 AA. Text colour pairs are checked for 4.5:1 contrast in both modes. Read the full statement on the{' '}
          <Link href="/accessibility" className="text-link hover:underline">{copy.t('brand.accessibility-page')}</Link>.
        </p>
      </section>
    </div>
  );
}
