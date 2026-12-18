
import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  BrainCircuit,
  ClipboardList,
  LayoutDashboard,
  Menu,
  Plus,
  RotateCcw,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';

import { AuroraBackground } from '../ui/AuroraBackground';
import { Badge } from '../ui/Badge';
import { BrandLogo } from '../ui/BrandLogo';
import { Button } from '../ui/Button';
import { useDemo } from '../../context/DemoContext';

const NAV_ITEMS = [
  { label: 'Overview', path: '/demo/dashboard', icon: LayoutDashboard },
  { label: 'Incidents', path: '/demo/cases', icon: ClipboardList },
  { label: 'Engineering Memory', path: '/demo/memory', icon: BrainCircuit },
  { label: 'Settings', path: '/demo/settings', icon: Settings },
];

function Navigation({ onNavigate }) {
  return (
    <nav className="space-y-1">
      <p className="px-3 pb-3 pt-5 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
        Workspace
      </p>

      {NAV_ITEMS.map(({ label, path, icon: Icon }) => (
        <NavLink
          key={path}
          to={path}
          end={path === '/demo/dashboard'}
          onClick={onNavigate}
          className={({ isActive }) =>
            `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
              isActive
                ? 'border border-violet-400/20 bg-violet-500/10 text-violet-200'
                : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'
            }`
          }
        >
          <Icon className="h-4 w-4 shrink-0" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

export default function DemoAppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState('');

  const navigate = useNavigate();
  const { workspace, resetWorkspace, isActive } = useDemo();

  const handleReset = async () => {
    if (resetting) return;

    const confirmed = window.confirm(
      'Reset the demo workspace? All changes made during this demo will be replaced with the three original sample incidents.'
    );

    if (!confirmed) return;

    setResetting(true);
    setResetError('');

    try {
      await resetWorkspace();
      navigate('/demo/dashboard');
    } catch (error) {
      setResetError(
        error.message || 'Unable to reset the demo workspace.'
      );
    } finally {
      setResetting(false);
    }
  };

  // If the session expires or becomes unavailable,
  // send the judge to the interactive demo entry page.
  if (!isActive) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080A12] px-5 text-center text-slate-300">
        <div>
          <ShieldCheck className="mx-auto mb-4 h-8 w-8 text-violet-300" />

          <p className="text-lg font-semibold text-white">
            Demo session unavailable
          </p>

          <p className="mt-2 text-sm text-slate-400">
            Your isolated demo session may have expired.
            Start a new session to continue exploring FixLoop AI.
          </p>

          <Button
            className="mt-5"
            onClick={() => navigate('/demo/start')}
          >
            Restart interactive demo
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen bg-[#080A12] text-white">
      <AuroraBackground intensity="default" />

      {/* Desktop Sidebar */}
      <aside className="relative z-10 hidden w-64 shrink-0 flex-col border-r border-white/[0.07] bg-[#090B12]/85 px-4 py-5 backdrop-blur-xl lg:flex">
        <Link to="/demo/dashboard" className="mb-7 px-2">
          <BrandLogo />
        </Link>

        <div className="rounded-xl border border-violet-400/15 bg-violet-500/[0.07] p-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-violet-300" />
            <span className="text-xs font-semibold text-violet-200">
              Judge Demo Workspace
            </span>
          </div>

          <p className="mt-2 truncate text-[10px] text-slate-500">
            ID: {workspace?.id || 'Initializing'}
          </p>

          <div className="mt-3">
            <Badge variant="success">Isolated environment</Badge>
          </div>
        </div>

        <Navigation />

        <div className="mt-auto border-t border-white/[0.07] pt-4">
          <Button
            variant="secondary"
            className="w-full justify-center"
            onClick={handleReset}
            disabled={resetting}
          >
            <RotateCcw className="mr-2 h-4 w-4" />
            {resetting ? 'Resetting...' : 'Reset demo data'}
          </Button>

          {resetError && (
            <p className="mt-2 text-xs text-rose-300">
              {resetError}
            </p>
          )}

          <Link
            to="/"
            className="mt-4 flex items-center gap-2 px-3 text-xs text-slate-500 transition hover:text-white"
          >
            <Activity className="h-3.5 w-3.5" />
            Back to main site
          </Link>
        </div>
      </aside>

      {/* Mobile Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Mobile Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-white/[0.08] bg-[#090B12] px-4 py-5 transition-transform duration-200 lg:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="mb-7 flex items-center justify-between px-2">
          <Link
            to="/demo/dashboard"
            onClick={() => setMobileOpen(false)}
          >
            <BrandLogo />
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="rounded-xl border border-violet-400/15 bg-violet-500/[0.07] p-3">
          <p className="text-xs font-semibold text-violet-200">
            Judge Demo Workspace
          </p>

          <p className="mt-2 truncate text-[10px] text-slate-500">
            ID: {workspace?.id || 'Initializing'}
          </p>
        </div>

        <Navigation onNavigate={() => setMobileOpen(false)} />

        <div className="mt-auto border-t border-white/[0.07] pt-4">
          <Button
            variant="secondary"
            className="w-full justify-center"
            onClick={handleReset}
            disabled={resetting}
          >
            <RotateCcw className="mr-2 h-4 w-4" />
            {resetting ? 'Resetting...' : 'Reset demo data'}
          </Button>

          {resetError && (
            <p className="mt-2 text-xs text-rose-300">
              {resetError}
            </p>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-white/[0.07] bg-[#090B12]/75 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div>
              <p className="text-sm font-semibold text-white">
                Engineering Operations
              </p>

              <p className="hidden text-[11px] text-slate-500 sm:block">
                Investigate. Resolve. Remember.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Badge variant="success">Demo Mode</Badge>

            <Link
              to="/demo/cases/new"
              className="inline-flex items-center gap-2 rounded-xl border border-violet-400/20 bg-violet-500/15 px-3 py-2 text-xs font-medium text-violet-200 transition hover:bg-violet-500/25"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">
                New incident
              </span>
            </Link>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
