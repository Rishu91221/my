import { serverCopy } from '@/lib/site-copy';
export default async function Terms() {
  const copy = await serverCopy();
  return (
    <div className="container-page py-24 max-w-3xl prose dark:prose-invert">
      <h1>{copy.t('terms.terms-of-service')}</h1>
      <p>{copy.t('terms.last-updated-2026')}</p>
      <h2>{copy.t('terms.project-scoping')}</h2>
      <p>{copy.t('terms.all-projects-require-a')}</p>
      <h2>{copy.t('terms.intellectual-property')}</h2>
      <p>{copy.t('terms.upon-final-payment-full')}</p>
      
      <h2>{copy.t('terms.contact')}</h2>
      <p>
        For any questions regarding these terms, please contact us at <a href="mailto:hinovahorizon@gmail.com">{copy.t('terms.hinovahorizon-gmail-com')}</a>.
      </p>
    </div>
  );
}
