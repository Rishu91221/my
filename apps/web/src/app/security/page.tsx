import { serverCopy } from '@/lib/site-copy';
export const metadata = { title: 'Security' };

export default async function SecurityPage() {
  const copy = await serverCopy();
  return (
    <div className="container-page py-24 max-w-3xl prose prose-invert">
      <h1 className="text-h1 mb-8">{copy.t('security.security-trust')}</h1>
      
      <h2 className="text-xl font-bold mt-8 mb-4">{copy.t('security.data-handling')}</h2>
      <p className="text-secondary">
        We collect only the minimum necessary information to respond to your inquiries. 
        Your data is stored securely and never sold or shared with third parties.
      </p>

      <h2 className="text-xl font-bold mt-8 mb-4">{copy.t('security.access-control')}</h2>
      <p className="text-secondary">
        All internal systems and databases are protected with strict access controls, 
        multi-factor authentication, and regular audits.
      </p>

      <h2 className="text-xl font-bold mt-8 mb-4">{copy.t('security.hosting-infrastructure')}</h2>
      <p className="text-secondary">
        Our applications are hosted on enterprise-grade cloud infrastructure (Cloudflare & AWS) 
        with 99.9% uptime SLAs, automated backups, and DDoS protection.
      </p>

      <h2 className="text-xl font-bold mt-8 mb-4">{copy.t('security.compliance')}</h2>
      <p className="text-secondary">
        We adhere to global best practices, including GDPR and DPDP compliance, 
        for all projects handling user data.
      </p>
    </div>
  );
}
