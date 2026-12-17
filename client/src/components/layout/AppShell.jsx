
import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BrainCircuit,
  ClipboardList,
  FolderPlus,
  LayoutDashboard,
  LogOut,
  Menu,
  PlayCircle,
  Settings,
  User,
  X,
} from 'lucide-react';

import { AuroraBackground } from '../ui/AuroraBackground';
import { Badge } from '../ui/Badge';
import { BrandLogo } from '../ui/BrandLogo';
import { OrgSwitcher } from '../workspace/OrgSwitcher';
import {
  getProvisioningMeta,
  getRoleMeta,
} from '../workspace/workspaceBadges';

import { useAuth } from '../../context/AuthContext';
import { useOrg } from '../../context/OrgContext';
import { clearActiveOrganization } from '../../services/apiClient';

const BASE_NAV_ITEMS = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    end: true,
  },
  {
    to: '/cases',
    label: 'All Incidents',
    icon: ClipboardList,
    end: true,
  },
  {
    to: '/cases/new',
    label: 'New Case',
    icon: FolderPlus,
    writeOnly: true,
    end: true,
  },
  {
    to: '/memory',
    label: 'Memory Evolution',
    icon: BrainCircuit,
    end: true,
  },
  {
    to: '/settings',
    label: 'Settings',
    icon: Settings,
    end: true,
  },
];

export function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const { signOut } = useAuth();

  const {
    user,
    profile,
    activeOrganization,
    activeOrganizationId,
    activeOrganizationRole,
  } = useOrg();

  const navigate = useNavigate();

  const displayName =
    profile?.full_name ||
    user?.full_name ||
    user?.email?.split('@')[0] ||
    'Authenticated User';

  const canWriteIncidents =
    activeOrganizationRole !== 'viewer';

  const navItems = BASE_NAV_ITEMS.filter(
    (item) => !item.writeOnly || canWriteIncidents
  );

  const roleMeta = getRoleMeta(activeOrganizationRole);

  const provMeta = getProvisioningMeta(
    activeOrganization?.provisioning_status
  );

  async function handleSignOut() {
    clearActiveOrganization();
    await signOut();
    navigate('/login', { replace: true });
  }

  function renderNavLinks(onNavigate) {
    return (
      <nav className="space-y-1" aria-label="Workspace navigation">
        {navItems.map((item) => {
          const Icon = item.icon;

          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  isActive
                    ? 'border border-[#7C5CFF]/35 bg-[#7C5CFF]/15 text-white shadow-sm'
                    : 'border border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0 text-[#8B75FF]" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    );
  }

  return (
    <div className="relative flex min-h-screen">
      <AuroraBackground intensity="default" />

      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-white/[0.07] bg-[#090B12]/85 backdrop-blur-xl lg:flex">
        <div className="flex h-16 items-center border-b border-white/[0.07] px-5">
          <BrandLogo to="/dashboard" />
        </div>

        <div className="flex flex-1 flex-col justify-between p-4">
          <div className="space-y-5">
            <div>
              <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Active Organization
              </p>

              <OrgSwitcher />
            </div>

            <div>
              <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Workspace
              </p>

              {renderNavLinks(undefined)}
            </div>

            <div>
              <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Resources
              </p>

              <Link
                to="/demo"
                className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-white/[0.04] hover:text-slate-100"
              >
                <PlayCircle className="h-4 w-4 text-indigo-400" />
                <span>Judge Demo (Read-Only)</span>
              </Link>
            </div>
          </div>

          {/* Desktop User Profile */}
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#7C5CFF]/20 text-[#B6A7FF]">
                <User className="h-4 w-4" />
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">
                  {displayName}
                </p>

                <p className="truncate text-[11px] text-slate-400">
                  {user?.email || 'No email'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-white/[0.07] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close navigation backdrop"
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />

          <aside
            className="relative z-10 flex w-72 flex-col border-r border-white/[0.08] bg-[#0B0D14] p-4"
            aria-label="Mobile navigation"
          >
            <div className="mb-5 flex items-center justify-between">
              <BrandLogo to="/dashboard" />

              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close sidebar"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-5">
              <OrgSwitcher
                onAfterSelect={() => setSidebarOpen(false)}
              />
            </div>

            <div className="flex-1">
              {renderNavLinks(() => setSidebarOpen(false))}

              <div className="mt-5 border-t border-white/[0.07] pt-4">
                <Link
                  to="/demo"
                  onClick={() => setSidebarOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"
                >
                  <PlayCircle className="h-4 w-4 text-indigo-400" />
                  Judge Demo
                </Link>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/[0.08]"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-white/[0.07] bg-[#07080D]/80 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="rounded-xl p-2 text-slate-300 hover:bg-white/[0.06] hover:text-white lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <span className="truncate text-sm font-medium text-white">
              {activeOrganization?.name || 'Workspace'}
            </span>

            <Badge tone={roleMeta.tone}>
              {roleMeta.label}
            </Badge>

            <Badge
              tone={provMeta.tone}
              className="hidden sm:inline-flex"
            >
              {provMeta.label}
            </Badge>
          </div>

          <div className="flex items-center gap-3">
            {canWriteIncidents && (
              <Link
                to="/cases/new"
                className="hidden rounded-xl border border-[#7C5CFF]/40 bg-[#7C5CFF]/15 px-3 py-1.5 text-xs font-medium text-[#C4B8FF] transition-colors hover:bg-[#7C5CFF]/25 sm:inline-flex"
              >
                + New Case
              </Link>
            )}

            <Link
              to="/settings"
              className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-slate-200 transition-colors hover:bg-white/[0.07]"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400" />

              <span className="max-w-[140px] truncate">
                {displayName}
              </span>
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
          {/* Reset route state when the active organization changes */}
          <Outlet key={activeOrganizationId || 'no-org'} />
        </main>
      </div>
    </div>
  );
}
