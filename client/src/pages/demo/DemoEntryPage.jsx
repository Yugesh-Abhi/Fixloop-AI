
import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  LoaderCircle,
  ShieldCheck,
} from 'lucide-react';

import { useDemo } from '../../context/DemoContext';
import { Button } from '../../components/ui/Button';

export default function DemoEntryPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const { startDemo, isActive, loading, error } = useDemo();

  const startedRef = useRef(false);

  // Restore the page the user was viewing before refresh.
  const returnTo =
    typeof location.state?.from === 'string' &&
    location.state.from.startsWith('/demo/')
      ? location.state.from
      : '/demo/dashboard';

  useEffect(() => {
    if (isActive) {
      navigate(returnTo, { replace: true });
      return;
    }

    if (startedRef.current) return;

    startedRef.current = true;

    startDemo()
      .then(() => {
        navigate(returnTo, { replace: true });
      })
      .catch(() => {
        startedRef.current = false;
      });
  }, [isActive, navigate, startDemo, returnTo]);

  const retry = () => {
    if (startedRef.current || loading) return;

    startedRef.current = true;

    startDemo()
      .then(() => {
        navigate(returnTo, { replace: true });
      })
      .catch(() => {
        startedRef.current = false;
      });
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#080A12] px-5 text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(124,92,255,0.16),_transparent_60%)]" />

      <section className="relative w-full max-w-lg rounded-2xl border border-white/10 bg-[#10131F]/90 p-8 text-center shadow-2xl">
        <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-400/20 bg-violet-500/10">
          {error ? (
            <AlertCircle className="h-7 w-7 text-amber-400" />
          ) : (
            <ShieldCheck className="h-7 w-7 text-violet-300" />
          )}
        </div>

        <h1 className="text-2xl font-semibold tracking-tight">
          FixLoop AI
        </h1>

        <p className="mt-2 text-sm text-slate-400">
          Isolated Judge Demonstration Workspace
        </p>

        {error ? (
          <>
            <p className="mt-6 text-sm leading-6 text-amber-200">
              We couldn't initialize your demo workspace. Please check the
              connection and try again.
            </p>

            <Button
              onClick={retry}
              disabled={loading}
              className="mt-6 w-full"
            >
              {loading ? 'Retrying...' : 'Retry initialization'}
            </Button>
          </>
        ) : (
          <div className="mt-8">
            <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-violet-300" />

            <p className="mt-4 text-sm text-slate-300">
              Preparing your isolated demo workspace...
            </p>

            <p className="mt-2 text-xs text-slate-500">
              Loading synthetic incidents and investigation history.
            </p>
          </div>
        )}

        <div className="mt-8 border-t border-white/10 pt-5 text-xs text-slate-500">
          Demo data is isolated from production workspaces.
        </div>
      </section>
    </main>
  );
}
