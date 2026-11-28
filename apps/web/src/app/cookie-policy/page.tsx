import { serverCopy } from '@/lib/site-copy';
export const metadata = { title: 'Cookie Policy' };

export default async function CookiePolicy() {
  const copy = await serverCopy();
  return (
    <div className="container-page py-24 max-w-3xl prose prose-invert">
      <h1>{copy.t('cookie-policy.cookie-policy')}</h1>
      <p>{copy.t('cookie-policy.last-updated-2026')}</p>

      <h2>{copy.t('cookie-policy.what-are-cookies')}</h2>
      <p>
        Cookies are small text files stored on your device when you visit a website. They help
        the site remember your preferences and improve your experience.
      </p>

      <h2>{copy.t('cookie-policy.cookies-we-use')}</h2>
      <p>Nova Horizon uses a minimal number of cookies:</p>
      <ul>
        <li><strong>Theme preference:</strong> Remembers whether you prefer light or dark mode.</li>
        <li><strong>Admin session:</strong> Only if you are logged into our admin panel.</li>
      </ul>
      <p>
        We do not use cookies for advertising, tracking, or selling your data to third parties.
      </p>

      <h2>{copy.t('cookie-policy.third-party-services')}</h2>
      <p>
        If we integrate third-party services in the future (e.g., analytics), we will update
        this policy and request your consent where required.
      </p>

      <h2>{copy.t('cookie-policy.how-to-disable-cookies')}</h2>
      <p>
        You can disable cookies in your browser settings. Note that doing so may affect
        your theme preference on this site, but will not prevent you from using it.
      </p>

      <h2>{copy.t('cookie-policy.contact')}</h2>
      <p>
        Questions about this policy? Email us at <a href="mailto:hello@novahorizon.com">{copy.t('cookie-policy.hello-novahorizon-com')}</a>.
      </p>
    </div>
  );
}
