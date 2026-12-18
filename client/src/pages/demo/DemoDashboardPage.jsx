
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  ClipboardList,
  Layers3,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
} from 'lucide-react';

import { useDemo } from '../../context/DemoContext';
import { demoApiClient } from '../../services/demoApiClient';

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

const STATUSES = [
  'open',
  'investigating',
  'mitigated',
  'resolved',
  'closed',
];

const STATUS_CONFIG = {
  open: 'border-amber-400/20 bg-amber-400/10 text-amber-300',
  investigating: 'border-blue-400/20 bg-blue-400/10 text-blue-300',
  mitigated: 'border-violet-400/20 bg-violet-400/10 text-violet-300',
  resolved: 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300',
  closed: 'border-slate-400/20 bg-slate-400/10 text-slate-300',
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

  if (Number.isNaN(date.getTime())) return 'Date unavailable';

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function StatCard({ label, value, detail, icon: Icon, accent }) {
  const accents = {
    violet: 'border-[#7C5CFF]/25 bg-[#7C5CFF]/10 text-[#A78BFA]',
    amber: 'border-amber-400/20 bg-amber-400/10 text-amber-300',
    blue: 'border-blue-400/20 bg-blue-400/10 text-blue-300',
    green: 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300',
    purple: 'border-violet-400/20 bg-violet-400/10 text-violet-300',
  };

  return (
    <Card glass>
      <CardContent className="pt-6">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-slate-400">{label}</span>
          <div className={`flex h-9 w-9 items-center justify-center rounded-lg border ${accents[accent]}`}>
            <Icon className="h-4 w-4" />
          </div>
        </div>

        <p className="mt-3 text-2xl font-semibold tracking-tight text-white">
          {value}
        </p>

        <p className="mt-1 text-xs text-slate-500">{detail}</p>
      </CardContent>
    </Card>
  );
}

export default function DemoDashboardPage() {
  const {
    token,
    workspace,
    refreshWorkspace,
    isActive,
  } = useDemo();

  const [incidents, setIncidents] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const loadDashboard = useCallback(async () => {
    if (!token || !isActive) return;

    setLoading(true);
    setError(null);

    try {
      const [incidentResponse] = await Promise.all([
        demoApiClient.get('/incidents?page=1&limit=8', token),
        refreshWorkspace(),
      ]);

      const result = incidentResponse?.data;

      if (!Array.isArray(result?.incidents)) {
        throw new Error('The demo incident API returned an unexpected response.');
      }

      setIncidents(result.incidents);
      setPagination(result.pagination || null);
    } catch (err) {
      setError(err);
      setIncidents([]);
      setPagination(null);
    } finally {
      setLoading(false);
    }
  }, [token, isActive, refreshWorkspace]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, reloadKey]);

  const allIncidents = workspace?.state?.incidents || [];
  const statusCounts = Object.fromEntries(
    STATUSES.map((status) => [
      status,
      allIncidents.filter((incident) => incident.status === status).length,
    ])
  );

  const totalIncidents = pagination?.total ?? allIncidents.length;

  const resolvedCount =
    statusCounts.resolved + statusCounts.closed;

  const stats = [
    {
      label: 'Total Incidents',
      value: totalIncidents,
      detail: 'Incidents in this demo workspace',
      icon: Layers3,
      accent: 'violet',
    },
    {
      label: 'Open',
      value: statusCounts.open,
      detail: 'Awaiting investigation',
      icon: AlertCircle,
      accent: 'amber',
    },
    {
      label: 'Investigating',
      value: statusCounts.investigating,
      detail: 'Under active investigation',
      icon: Activity,
      accent: 'blue',
    },
    {
      label: 'Mitigated',
      value: statusCounts.mitigated,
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
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              Incident Overview
            </h1>
            <Badge tone="violet">Judge Demo</Badge>
          </div>

          <p className="mt-1 text-sm text-slate-400">
            Investigate incidents, validate resolutions and explore
            persistent engineering knowledge.
          </p>

          <p className="mt-2 text-xs text-slate-500">
            Isolated workspace · Synthetic incident data
          </p>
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

          <Link to="/demo/cases/new">
            <Button size="sm">
              <Plus className="h-4 w-4" />
              New Incident
            </Button>
          </Link>
        </div>
      </div>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-200">
            Workspace Metrics
          </h2>
          <span className="text-xs text-slate-500">
            Live demo workspace data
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

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Recent Incidents</CardTitle>
              <CardDescription>
                Latest incidents in this isolated workspace.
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
            ) : error ? (
              <div className="rounded-xl border border-red-400/20 bg-red-400/[0.06] p-5">
                <div className="flex items-center gap-2 text-sm font-medium text-red-300">
                  <AlertCircle className="h-4 w-4" />
                  Unable to load demo incidents
                </div>

                <p className="mt-2 text-sm text-slate-400">
                  {error.message || 'An unexpected error occurred.'}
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
                icon={ClipboardList}
                title="No incidents recorded"
                description="Create an incident to begin an investigation in this demo workspace."
                action={
                  <Link to="/demo/cases/new">
                    <Button size="sm">
                      <Plus className="h-4 w-4" />
                      Create Incident
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="space-y-3">
                {incidents.map((incident) => (
                  <Link
                    key={incident.id}
                    to={`/demo/cases/${incident.id}`}
                    className="group block rounded-xl border border-white/[0.07] bg-white/[0.02] p-4 transition-all hover:border-[#7C5CFF]/40 hover:bg-white/[0.04]"
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold tracking-wide text-[#A78BFA]">
                            {incident.incident_key || incident.id}
                          </span>
                          <span className="text-xs text-slate-600">
                            {formatDate(incident.created_at)}
                          </span>
                        </div>

                        <h3 className="mt-2 truncate text-sm font-semibold text-slate-100 group-hover:text-[#C4B5FD]">
                          {incident.title}
                        </h3>

                        <p className="mt-1 text-xs text-slate-400">
                          {incident.service || incident.service_name || 'Unspecified service'}
                          {incident.environment && (
                            <span className="ml-2 capitalize text-slate-500">
                              · {incident.environment}
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${SEVERITY_CONFIG[incident.severity] || SEVERITY_CONFIG.low}`}>
                          {incident.severity || 'Unknown'}
                        </span>

                        <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${STATUS_CONFIG[incident.status] || STATUS_CONFIG.open}`}>
                          {incident.status || 'Unknown'}
                        </span>

                        <ArrowRight className="ml-1 h-4 w-4 text-slate-600 transition-all group-hover:translate-x-1 group-hover:text-[#A78BFA]" />
                      </div>
                    </div>
                  </Link>
                ))}

                {totalIncidents > incidents.length && (
                  <p className="pt-2 text-center text-xs text-slate-500">
                    Showing {incidents.length} of {totalIncidents} incidents.
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle>Platform Health</CardTitle>
              <CardDescription>
                Demo environment and memory integration status.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-300">
                    <Server className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-200">Demo API</p>
                    <p className="text-xs text-slate-500">Isolated backend</p>
                  </div>
                </div>
                <Badge tone={error ? 'danger' : loading ? 'neutral' : 'success'}>
                  {error ? 'Unavailable' : loading ? 'Checking' : 'Connected'}
                </Badge>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-400/10 text-violet-300">
                    <BrainCircuit className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-200">Engineering Memory</p>
                    <p className="text-xs text-slate-500">Illustrative demo records</p>
                  </div>
                </div>
                <Badge tone="warning">Simulated</Badge>
              </div>

              <p className="text-xs leading-relaxed text-slate-500">
                Demo memory is isolated sample data. It does not connect to
                or write to a real Hindsight memory bank.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <BrainCircuit className="h-4 w-4 text-[#A78BFA]" />
                <CardTitle>Engineering Memory</CardTitle>
              </div>
              <CardDescription>
                Explore retained knowledge from sample investigations.
              </CardDescription>
            </CardHeader>

            <CardContent>
              <div className="rounded-xl border border-[#7C5CFF]/20 bg-[#7C5CFF]/[0.07] p-4">
                <p className="text-sm leading-relaxed text-slate-300">
                  Explore how investigation outcomes can become reusable
                  operational knowledge for future incidents.
                </p>

                <Link
                  to="/demo/memory"
                  className="mt-4 flex items-center justify-between text-sm font-medium text-[#B7A6FF] transition-colors hover:text-white"
                >
                  Explore Demo Memory
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center gap-3 pt-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#7C5CFF]/20 bg-[#7C5CFF]/10 text-[#A78BFA]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-200">
                  Workspace Isolation
                </p>
                <p className="text-xs text-slate-500">
                  Changes remain inside this demo session.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
