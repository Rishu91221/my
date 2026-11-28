import { WithdrawEnquiry } from '@/components/marketing/WithdrawEnquiry';

export const metadata = { title: 'Withdraw your enquiry', robots: { index: false, follow: false } };

export default function WithdrawPage({ searchParams }: { searchParams: { token?: string } }) {
  const token = searchParams.token ?? '';
  const valid = /^[a-f0-9]{48}$/.test(token);
  return (
    <div className="container-page max-w-2xl space-y-6 py-24">
      <h1 className="text-h2">Withdraw your saved enquiry</h1>
      {valid ? (
        <WithdrawEnquiry token={token} />
      ) : (
        <p className="text-secondary">This link is not valid. If you need help, contact us and we will sort it out.</p>
      )}
    </div>
  );
}
