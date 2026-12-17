
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Clock3,
  FolderKanban,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Layers3,
} from 'lucide-react';

import { useOrg } from '../../context/OrgContext';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';

import { listIncidents } from '../../services/incidentService';
import { fetchServerHealth } from '../../services/healthService';

const INCIDENT_STATUSES = [
  'open',
  'investigating',
  'mitigated',
  'resolved',
  'closed',
];

const STATUS_CONFIG = {
  open: {
    label: 'Open',
    className: 'border-amber-400/20 bg-amber-400/10 text-amber-300',
  },
  investigating: {
    label: 'Investigating',
    className: 'border-blue-400/20 bg-blue-400/10 text-blue-300',
  },
  mitigated: {
    label: 'Mitigated',
    className: 'border-violet-400/20 bg-violet-400/10 text-violet-300',
  },
  resolved: {
    label: 'Resolved',
    className: 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300',
  },
  closed: {
    label: 'Closed',
    className: 'border-slate-400/20 bg-slate-400/10 text-slate-300',
  },
};

const SEVERITY_CONFIG = {
  critical: 'border-red-400/20 bg-red-400/10 text-red-300',
  high: 'border-orange-400/20 bg-orange-400/10 text-orange-300',
  medium: 'border-amber-400/20 bg-amber-400/10 text-amber-300',
  low: 'border-slate-400/20 bg-slate-400/10 text-slate-300',
};

function formatDate(value) {
  if (!value) return 'Date unavailable';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Date unavailable';
  }

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function getStatusConfig(status) {
  return STATUS_CONFIG[status] || {
    label: status || 'Unknown',
    className: 'border-slate-400/20 bg-slate-400/10 text-slate-300',
  };
}

function getSeverityClass(severity) {
  return SEVERITY_CONFIG[severity] ||
    'border-slate-400/20 bg-slate-400/10 text-slate-300';
}

function StatCard({ label, value, detail, icon: Icon, accent = 'violet' }) {
  const accentClasses = {
    violet: 'border-[#7C5CFF]/25 bg-[#7C5CFF]/10 text-[#A78BFA]',
    amber: 'border-amber-400/20 bg-amber-400/10 text-amber-300',
    blue: 'border-blue-400/20 bg-blue-400/10 text-blue-300',
    purple: 'border-violet-400/20 bg-violet-400/10 text-violet-300',
    green: 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300',
  };

  return (
    <Card glass>
      <CardContent className="pt-6">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-slate-400">
            {label}
          </span>
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${accentClasses[accent]}`}
          >
            <Icon className="h-4 w-4" />
          </div>
        </div>

        <p className="mt-3 text-2xl font-semibold tracking-tight text-white">
          {value}
        </p>

        <p className="mt-1 text-xs text-slate-500">
          {detail}
        </p>
      </CardContent>
    </Card>
  );
}

export function DashboardPage() {
  const {
    activeOrganization,
    activeOrganizationId,
    activeOrganizationRole,
  } = useOrg();

  const [incidents, setIncidents] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [statusCounts, setStatusCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [incidentError, setIncidentError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(false);

  const canCreateIncident = [
    'owner',
    'admin',
    'engineer',
  ].includes(activeOrganizationRole);

  const loadDashboard = useCallback(async (signal) => {
    if (!activeOrganizationId) {
      setIncidents([]);
      setPagination(null);
      setStatusCounts({});
      setLoading(false);
      return;
    }

    setLoading(true);
    setIncidentError(null);

    try {
      // Fetch the latest incidents and exact counts for every status.
      // A limit of 1 is sufficient because the backend returns count: 'exact'.
      const [recentResult, ...statusResults] = await Promise.all([
        listIncidents(
          { page: 1, limit: 8 },
          { orgId: activeOrganizationId, signal }
        ),

        ...INCIDENT_STATUSES.map((status) =>
          listIncidents(
            { page: 1, limit: 1, status },
            { orgId: activeOrganizationId, signal }
          )
        ),
      ]);

      if (signal.aborted) return;

      if (!Array.isArray(recentResult?.incidents)) {
        throw new Error('The incident API returned an unexpected response.');
      }

      const nextStatusCounts = {};

      INCIDENT_STATUSES.forEach((status, index) => {
        const result = statusResults[index];

        nextStatusCounts[status] =
          result?.pagination?.total ??
          result?.incidents?.length ??
          0;
      });

      setIncidents(recentResult.incidents);
      setPagination(recentResult.pagination || null);
      setStatusCounts(nextStatusCounts);
    } catch (error) {
      if (signal.aborted || error?.code === 'REQUEST_ABORTED') {
        return;
      }

      setIncidentError(error);
      setIncidents([]);
      setPagination(null);
      setStatusCounts({});
    } finally {
      if (!signal.aborted) {
        setLoading(false);
      }
    }
  }, [activeOrganizationId]);

  useEffect(() => {
    const controller = new AbortController();

    loadDashboard(controller.signal);

    return () => {
      controller.abort();
    };
  }, [loadDashboard, reloadKey]);

  useEffect(() => {
    let active = true;

    fetchServerHealth()
      .then((data) => {
        if (active) {
          setHealth(data);
          setHealthError(false);
        }
      })
      .catch(() => {
        if (active) {
          setHealthError(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const totalIncidents = pagination?.total ?? 0;

  const resolvedCount =
    (statusCounts.resolved || 0) +
    (statusCounts.closed || 0);

  const stats = [
    {
      label: 'Total Incidents',
      value: totalIncidents,
      detail: 'All incidents in this workspace',
      icon: Layers3,
      accent: 'violet',
    },
    {
      label: 'Open',
      value: statusCounts.open ?? 0,
      detail: 'Awaiting investigation',
      icon: AlertCircle,
      accent: 'amber',
    },
    {
      label: 'Investigating',
      value: statusCounts.investigating ?? 0,
      detail: 'Under active investigation',
      icon: Activity,
      accent: 'blue',
    },
    {
      label: 'Mitigated',
      value: statusCounts.mitigated ?? 0,
      detail: 'Impact mitigation recorded',
      icon: ShieldCheck,
      accent: 'purple',
    },
    {
      label: 'Resolved / Closed',
      value: resolvedCount,
      detail: 'Completed incidents',
      icon: CheckCircle2,
      accent: 'green',
    },
  ];

  return (
    <div className="space-y-8">

      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              Incident Overview
            </h1>
            <Badge tone="violet">Live Workspace</Badge>
          </div>

          <p className="mt-1 text-sm text-slate-400">
            Monitor incidents, track investigations and understand
            reliability across your workspace.
          </p>

          {activeOrganization && (
            <p className="mt-2 text-xs text-slate-500">
              Workspace: {activeOrganization.name}
              {activeOrganizationRole && (
                <span className="ml-2 capitalize">
                  · {activeOrganizationRole}
                </span>
              )}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setReloadKey((key) => key + 1)}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>

          <Link to="/demo">
            <Button variant="secondary" size="sm">
              <FolderKanban className="h-4 w-4" />
              Judge Demo
            </Button>
          </Link>

          {canCreateIncident && (
            <Link to="/cases/new">
              <Button size="sm">
                <Plus className="h-4 w-4" />
                New Incident
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Incident Statistics */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-200">
            Workspace Metrics
          </h2>

          <span className="text-xs text-slate-500">
            Organization-wide exact counts
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          {stats.map((stat) => (
            <StatCard
              key={stat.label}
              {...stat}
              value={loading ? '—' : stat.value}
            />
          ))}
        </div>
      </section>

      {/* Main Dashboard Content */}
      <div className="grid gap-6 lg:grid-cols-12">

        {/* Recent Incidents */}
        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Recent Incidents</CardTitle>
              <CardDescription>
                Latest incidents recorded in this workspace.
              </CardDescription>
            </div>

            <Badge tone="neutral">
              {loading ? 'Loading' : `${totalIncidents} Total`}
            </Badge>
          </CardHeader>

          <CardContent>
            {loading ? (
              <div className="space-y-3 py-4">
                {[1, 2, 3].map((item) => (
                  <div
                    key={item}
                    className="h-20 animate-pulse rounded-xl border border-white/[0.06] bg-white/[0.03]"
                  />
                ))}
              </div>
            ) : incidentError ? (
              <div className="rounded-xl border border-red-400/20 bg-red-400/[0.06] p-5">
                <div className="flex items-center gap-2 text-sm font-medium text-red-300">
                  <AlertCircle className="h-4 w-4" />
                  Unable to load incidents
                </div>

                <p className="mt-2 text-sm text-slate-400">
                  {incidentError.message || 'An unexpected error occurred.'}
                </p>

                <Button
                  className="mt-4"
                  size="sm"
                  variant="secondary"
                  onClick={() => setReloadKey((key) => key + 1)}
                >
                  <RefreshCw className="h-4 w-4" />
                  Try Again
                </Button>
              </div>
            ) : incidents.length === 0 ? (
              <EmptyState
                icon={FolderKanban}
                title="No incidents recorded yet"
                description={
                  canCreateIncident
                    ? 'Create your first incident to start an investigation and track its progress.'
                    : 'No incidents have been recorded in this workspace yet.'
                }
                action={
                  canCreateIncident ? (
                    <Link to="/cases/new">
                      <Button size="sm">
                        <Plus className="h-4 w-4" />
                        Create First Incident
                      </Button>
                    </Link>
                  ) : null
                }
              />
            ) : (
              <div className="space-y-3">
                {incidents.map((incident) => {
                  const status = getStatusConfig(incident.status);

                  return (
                    <Link
                      key={incident.id}
                      to={`/cases/${incident.id}`}
                      className="group block rounded-xl border border-white/[0.07] bg-white/[0.02] p-4 transition-all hover:border-[#7C5CFF]/40 hover:bg-white/[0.04]"
                    >
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold tracking-wide text-[#A78BFA]">
                              {incident.incident_key || 'Incident'}
                            </span>

                            <span className="text-xs text-slate-600">
                              {formatDate(incident.created_at)}
                            </span>
                          </div>

                          <h3 className="mt-2 truncate text-sm font-semibold text-slate-100 transition-colors group-hover:text-[#C4B5FD]">
                            {incident.title}
                          </h3>

                          <p className="mt-1 text-xs text-slate-400">
                            {incident.service_name || 'Unspecified service'}
                            {incident.environment && (
                              <span className="ml-2 capitalize text-slate-500">
                                · {incident.environment}
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${getSeverityClass(incident.severity)}`}
                          >
                            {incident.severity || 'Unknown'}
                          </span>

                          <span
                            className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${status.className}`}
                          >
                            {status.label}
                          </span>

                          <ArrowRight className="ml-1 h-4 w-4 text-slate-600 transition-all group-hover:translate-x-1 group-hover:text-[#A78BFA]" />
                        </div>
                      </div>
                    </Link>
                  );
                })}

                {totalIncidents > incidents.length && (
                  <p className="pt-2 text-center text-xs text-slate-500">
                    Showing the {incidents.length} most recent of {totalIncidents} incidents.
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Platform Status */}
        <div className="space-y-6 lg:col-span-4">

          <Card>
            <CardHeader>
              <CardTitle>Platform Health</CardTitle>
              <CardDescription>
                API connectivity and memory integration.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
                    <Server className="h-4 w-4" />
                  </div>

                  <div>
                    <p className="text-sm font-medium text-slate-200">
                      API Server
                    </p>
                    <p className="text-xs text-slate-500">
                      Express backend
                    </p>
                  </div>
                </div>

                <Badge tone={health?.ok ? 'success' : healthError ? 'danger' : 'neutral'}>
                  {health?.ok ? 'Online' : healthError ? 'Offline' : 'Checking'}
                </Badge>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-400/10 text-violet-300">
                    <BrainCircuit className="h-4 w-4" />
                  </div>

                  <div>
                    <p className="text-sm font-medium text-slate-200">
                      Hindsight Memory
                    </p>
                    <p className="text-xs text-slate-500">
                      Persistent investigation memory
                    </p>
                  </div>
                </div>

                <Badge tone="warning">Pending</Badge>
              </div>

              <p className="text-xs leading-relaxed text-slate-500">
                Hindsight metrics will appear after the actual memory
                integration and provisioning workflow is implemented.
                No synthetic memory activity is displayed.
              </p>
            </CardContent>
          </Card>

          {/* Memory Navigation */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <BrainCircuit className="h-4 w-4 text-[#A78BFA]" />
                <CardTitle>Investigation Memory</CardTitle>
              </div>

              <CardDescription>
                Explore the planned memory evolution experience.
              </CardDescription>
            </CardHeader>

            <CardContent>
              <div className="rounded-xl border border-[#7C5CFF]/20 bg-[#7C5CFF]/[0.07] p-4">
                <p className="text-sm leading-relaxed text-slate-300">
                  FixLoop is designed to build on investigation history
                  and retain useful operational knowledge across incidents.
                </p>

                <Link
                  to="/memory"
                  className="mt-4 flex items-center justify-between text-sm font-medium text-[#B7A6FF] transition-colors hover:text-white"
                >
                  Open Memory Evolution
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* Workspace Role */}
          <Card>
            <CardContent className="flex items-center gap-3 pt-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#7C5CFF]/20 bg-[#7C5CFF]/10 text-[#A78BFA]">
                <ShieldCheck className="h-5 w-5" />
              </div>

              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-200">
                  Workspace Access
                </p>
                <p className="text-xs capitalize text-slate-500">
                  {activeOrganizationRole || 'Membership'} role
                  {' · '}
                  {canCreateIncident ? 'Incident creation enabled' : 'Read-only access'}
                </p>
              </div>
            </CardContent>
          </Card>

        </div>
      </div>
    </div>
  );
}

export default DashboardPage;
