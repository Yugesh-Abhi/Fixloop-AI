import { Outlet } from 'react-router-dom';
import { AlertCircle, LogOut, RotateCcw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useOrg } from '../../context/OrgContext';
import { AuroraBackground } from '../ui/AuroraBackground';
import { BrandLogo } from '../ui/BrandLogo';
import { Button } from '../ui/Button';
import { Card, CardContent } from '../ui/Card';
import { LoadingScreen } from '../ui/LoadingScreen';
import { WorkspaceOnboarding } from './WorkspaceOnboarding';

/**
 * Ensures authenticated users have a hydrated workspace and active organization
 * before accessing protected application routes.
 * Never falls back to onboarding when workspace hydration fails.
 */
export function WorkspaceGate() {
  const { signOut } = useAuth();
  const { organizations, activeOrganization, loading, error, refreshWorkspace } = useOrg();

  if (loading) {
    return <LoadingScreen message="Loading your workspace..." />;
  }

  if (error) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center px-4 py-12">
        <AuroraBackground />
        <div className="w-full max-w-md space-y-6">
          <div className="flex justify-center">
            <BrandLogo to="/" />
          </div>
          <Card glass>
            <CardContent className="pt-7 space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/15 text-rose-300">
                  <AlertCircle className="h-5 w-5" />
                </div>
                <div>
                  <h1 className="text-lg font-semibold text-white">
                    Unable to load workspace
                  </h1>
                  <p className="mt-1 text-sm leading-relaxed text-slate-400">
                    {error.message || 'We could not connect to the FixLoop API server.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
                <Button onClick={() => refreshWorkspace()} className="flex-1">
                  <RotateCcw className="h-4 w-4" />
                  Retry
                </Button>
                <Button variant="secondary" onClick={signOut} className="flex-1">
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (organizations.length === 0 || !activeOrganization) {
    return <WorkspaceOnboarding />;
  }

  return <Outlet />;
}
