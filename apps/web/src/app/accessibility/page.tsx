import { serverCopy } from '@/lib/site-copy';
export const metadata = { title: 'Accessibility' };

export default async function AccessibilityPage() {
  const copy = await serverCopy();
  return (
    <div className="container-page py-24 max-w-3xl prose prose-invert">
      <h1>{copy.t('accessibility.accessibility-statement')}</h1>
      <p>{copy.t('accessibility.last-updated-2026')}</p>

      <p>
        Nova Horizon is committed to ensuring digital accessibility for all users, including
        those with disabilities. We continuously improve the user experience for everyone and
        apply the relevant accessibility standards.
      </p>

      <h2>{copy.t('accessibility.conformance-status')}</h2>
      <p>
        The Web Content Accessibility Guidelines (WCAG) defines requirements for designers and
        developers to improve accessibility. Our site is designed to conform to <strong>{copy.t('accessibility.wcag-2-1-level')}</strong>.
      </p>

      <h2>{copy.t('accessibility.accessibility-features')}</h2>
      <ul>
        <li>{copy.t('accessibility.semantic-html-structure-for')}</li>
        <li>{copy.t('accessibility.keyboard-navigation-throughout-the')}</li>
        <li>{copy.t('accessibility.focus-indicators-on-all')}</li>
        <li>{copy.t('accessibility.skip-to-content-link')}</li>
        <li>{copy.t('accessibility.alt-text-on-all')}</li>
        <li>Respects <code>{copy.t('accessibility.prefers-reduced-motion')}</code> for animations</li>
        <li>{copy.t('accessibility.sufficient-color-contrast-in')}</li>
      </ul>

      <h2>{copy.t('accessibility.feedback')}</h2>
      <p>
        We welcome your feedback on the accessibility of Nova Horizon. If you encounter
        accessibility barriers, please contact us at{' '}
        <a href="mailto:hinovahorizon@gmail.com">{copy.t('accessibility.hinovahorizon-gmail-com')}</a>. We aim to respond
        within 3 business days.
      </p>
    </div>
  );
}
