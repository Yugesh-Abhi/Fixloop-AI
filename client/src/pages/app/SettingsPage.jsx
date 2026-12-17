import { useEffect, useState } from 'react';
import { Building2, Info, Plus, ShieldCheck, User } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { CreateWorkspaceModal } from '../../components/workspace/CreateWorkspaceModal';
import { getProvisioningMeta, getRoleMeta } from '../../components/workspace/workspaceBadges';
import { useAuth } from '../../context/AuthContext';
import { useOrg } from '../../context/OrgContext';
import { fetchServerHealth } from '../../services/healthService';

const ROLE_CAPABILITY_NOTES = {
  owner: 'Full organization ownership, workspace creation, and operational incident access.',
  admin: 'Administrative workspace permissions and operational incident access.',
  engineer: 'Operational software incident creation, investigation, and updates.',
  viewer: 'Read-only operational access. Incident creation and editing are disabled.',
};

export function SettingsPage() {
  const { isConfigured } = useAuth();
  const {
    user,
    profile,
    organizations,
    activeOrganization,
    activeOrganizationRole,
    switchOrganization,
  } = useOrg();

  const [health, setHealth] = useState(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetchServerHealth()
      .then((data) => {
        if (active) setHealth(data);
      })
      .catch(() => {
        if (active) setHealth({ ok: false });
      });
    return () => {
      active = false;
    };
  }, []);

  const fullName = profile?.full_name || user?.full_name || 'Not set';
  const email = profile?.email || user?.email || 'Unavailable';
  const roleMeta = getRoleMeta(activeOrganizationRole);
  const provisioningMeta = getProvisioningMeta(activeOrganization?.provisioning_status);
  const hindsightBackendStatus = health?.integrations?.hindsightMemory || 'pending_integration';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Workspace Settings</h1>
          <p className="mt-1 text-sm text-slate-400">
            Account profile, active organization configuration, and integration readiness.
          </p>
        </div>

        <Button size="sm" onClick={() => setCreateModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Create Workspace
        </Button>
      </div>

      {/* User Profile */}
      <Card glass>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-4 w-4 text-[#8B75FF]" />
            Account Profile
          </CardTitle>
          <CardDescription>
            Hydrated from <code className="font-mono text-xs">/api/v1/me</code> and Supabase
            Authentication.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-white/[0.07] bg-[#090B12] p-4">
            <p className="text-xs uppercase tracking-wider text-slate-500">Full Name</p>
            <p className="mt-1 text-sm font-medium text-white">{fullName}</p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-[#090B12] p-4">
            <p className="text-xs uppercase tracking-wider text-slate-500">Email</p>
            <p className="mt-1 text-sm font-medium text-white">{email}</p>
          </div>
        </CardContent>
      </Card>

      {/* Active Organization */}
      <Card glass>
        <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#8B75FF]" />
              Active Organization
            </CardTitle>
            <CardDescription>
              Tenant-isolated workspace metadata and role permissions.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={roleMeta.tone}>{roleMeta.label}</Badge>
            <Badge tone={provisioningMeta.tone}>{provisioningMeta.label}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-white/[0.07] bg-[#090B12] p-4">
              <p className="text-xs uppercase tracking-wider text-slate-500">Organization Name</p>
              <p className="mt-1 text-sm font-medium text-white">
                {activeOrganization?.name || 'Unavailable'}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#090B12] p-4">
              <p className="text-xs uppercase tracking-wider text-slate-500">Workspace Slug</p>
              <p className="mt-1 font-mono text-sm text-[#C4B8FF]">
                {activeOrganization?.slug || 'Unavailable'}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#090B12] p-4">
              <p className="text-xs uppercase tracking-wider text-slate-500">Membership Role</p>
              <p className="mt-1 text-sm font-medium text-white">{roleMeta.label}</p>
              <p className="mt-1 text-xs text-slate-400">
                {ROLE_CAPABILITY_NOTES[activeOrganizationRole] || 'Organization member'}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#090B12] p-4">
              <p className="text-xs uppercase tracking-wider text-slate-500">Provisioning Status</p>
              <p className="mt-1 text-sm font-medium text-white">
                {activeOrganization?.provisioning_status || 'pending'}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Hindsight bank provisioning remains pending until Hindsight integration is enabled.
              </p>
            </div>
          </div>

          {organizations.length > 1 && (
            <div className="rounded-xl border border-white/[0.07] bg-[#090B12] p-4">
              <p className="text-xs uppercase tracking-wider text-slate-500">
                Your Organizations ({organizations.length})
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {organizations.map((org) => {
                  const isCurrent = org.id === activeOrganization?.id;
                  return (
                    <button
                      key={org.id}
                      type="button"
                      onClick={() => switchOrganization(org.id)}
                      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                        isCurrent
                          ? 'border-[#7C5CFF]/50 bg-[#7C5CFF]/15 text-white'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08] hover:text-white'
                      }`}
                    >
                      <span>{org.name}</span>
                      <span className="font-mono text-[10px] text-slate-400">({org.role})</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {(activeOrganizationRole === 'owner' || activeOrganizationRole === 'admin') && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#7C5CFF]/25 bg-[#7C5CFF]/10 p-3.5 text-xs leading-relaxed text-[#D7CEFF]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#8B75FF]" />
              <span>
                You have {roleMeta.label.toLowerCase()} privileges in this workspace. Member invite
                and role-management endpoints are deferred to a future phase.
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Integration Readiness */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#8B75FF]" />
            Integration Readiness
          </CardTitle>
          <CardDescription>
            Live environment flags without exposing secret keys.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#090B12] px-4 py-3">
            <span className="text-sm text-slate-200">Supabase Auth Client</span>
            <Badge tone={isConfigured ? 'emerald' : 'amber'}>
              {isConfigured ? 'Configured' : 'Env Required'}
            </Badge>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#090B12] px-4 py-3">
            <span className="text-sm text-slate-200">Express API Server</span>
            <Badge tone={health?.ok ? 'emerald' : 'neutral'}>
              {health?.ok ? 'Reachable' : 'Not Connected'}
            </Badge>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#090B12] px-4 py-3">
            <div>
              <span className="text-sm text-slate-200">Hindsight Persistent Memory</span>
              <p className="mt-0.5 text-xs text-slate-500">
                Hindsight bank provisioning is not yet enabled; workspace status remains{' '}
                <span className="font-mono text-slate-400">
                  {activeOrganization?.provisioning_status || 'pending'}
                </span>
                .
              </p>
            </div>
            <Badge tone="amber">
              {hindsightBackendStatus === 'configured'
                ? 'Env Set (Deferred)'
                : 'Pending Integration'}
            </Badge>
          </div>
        </CardContent>
      </Card>

      <CreateWorkspaceModal open={createModalOpen} onClose={() => setCreateModalOpen(false)} />
    </div>
  );
}
