import Link from 'next/link';
import { Button } from '@/components/ui/Button';

export default function NotFound() {
  return (
    <div className="container-page py-32 text-center max-w-lg mx-auto">
      <div className="text-8xl font-bold text-brand mb-4">404</div>
      <h1 className="text-3xl font-bold mb-4">Page not found</h1>
      <p className="text-secondary mb-8">
        The page you're looking for doesn't exist. It may have been moved or deleted.
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center">
        <Link href="/">
          <Button size="lg">Go home</Button>
        </Link>
        <Link href="/contact">
          <Button size="lg" variant="secondary">Contact us</Button>
        </Link>
      </div>
    </div>
  );
}
