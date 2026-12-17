import { Link } from 'react-router-dom';
import { LogOut, Sparkles } from 'lucide-react';
import { AuroraBackground } from '../ui/AuroraBackground';
import { Badge } from '../ui/Badge';
import { BrandLogo } from '../ui/BrandLogo';
import { Card, CardContent } from '../ui/Card';
import { useAuth } from '../../context/AuthContext';
import { WorkspaceCreateForm } from './WorkspaceCreateForm';

export function WorkspaceOnboarding() {
  const { user, signOut } = useAuth();

  const displayName =
    user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Engineer';

  return (
    <div className="relative flex min-h-screen flex-col justify-center px-4 py-12 sm:px-6">
      <AuroraBackground intensity="vivid" />

      <div className="mx-auto w-full max-w-lg">
        <div className="mb-8 flex items-center justify-between">
          <BrandLogo to="/" />
          <div className="flex items-center gap-3">
            <Link
              to="/demo"
              className="text-xs font-medium text-slate-400 transition-colors hover:text-white"
            >
              Judge Demo
            </Link>
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        <Card glass>
          <CardContent className="pt-7">
            <div className="mb-6">
              <Badge tone="violet" className="mb-3">
                <Sparkles className="h-3 w-3" />
                Workspace Onboarding
              </Badge>
              <h1 className="text-2xl font-semibold tracking-tight text-white">
                Welcome to FixLoop AI, {displayName}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                Create an isolated organization workspace to manage software incidents, track
                hypotheses, and retain verified root causes.
              </p>
            </div>

            <WorkspaceCreateForm />

            <p className="mt-5 text-center text-xs text-slate-500">
              You will be assigned as the initial workspace owner with isolated tenant access.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
