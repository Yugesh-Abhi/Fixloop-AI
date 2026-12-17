import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { AuroraBackground } from '../components/ui/AuroraBackground';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Button } from '../components/ui/Button';

export function NotFoundPage() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <AuroraBackground />
      <BrandLogo to="/" className="mb-8" />
      <p className="font-mono text-sm font-semibold text-[#8B75FF]">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">Page not found</h1>
      <p className="mt-2 max-w-md text-sm text-slate-400">
        The route you requested does not exist in FixLoop AI.
      </p>
      <div className="mt-6 flex items-center gap-3">
        <Link to="/">
          <Button>
            <ArrowLeft className="h-4 w-4" />
            Return Home
          </Button>
        </Link>
        <Link to="/demo">
          <Button variant="secondary">Judge Demo</Button>
        </Link>
      </div>
    </div>
  );
}
