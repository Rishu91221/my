import { serverCopy } from '@/lib/site-copy';
export default async function Privacy() {
  const copy = await serverCopy();
  return (
    <div className="container-page py-24 max-w-3xl prose dark:prose-invert">
      <h1>{copy.t('privacy.privacy-policy')}</h1>
      <p>{copy.t('privacy.last-updated-2026')}</p>
      <h2>{copy.t('privacy.information-we-collect')}</h2>
      <p>{copy.t('privacy.when-you-contact-us')}</p>
      <h2>{copy.t('privacy.how-we-use-it')}</h2>
      <p>{copy.t('privacy.we-use-this-information')}</p>
      
      <h2>{copy.t('privacy.contact')}</h2>
      <p>
        Questions about this policy? Email us at <a href="mailto:hinovahorizon@gmail.com">{copy.t('privacy.hinovahorizon-gmail-com')}</a>.
      </p>
    </div>
  );
}
