
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  Filter,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';

import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';

import { useOrg } from '../../context/OrgContext';
import { listIncidents } from '../../services/incidentService';

const PAGE_SIZE = 10;
const WRITABLE_ROLES = ['owner', 'admin', 'engineer'];

const STATUSES = [
  { value: '', label: 'All statuses' },
  { value: 'open', label: 'Open' },
  { value: 'investigating', label: 'Investigating' },
  { value: 'mitigated', label: 'Mitigated' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

const SEVERITIES = [
  { value: '', label: 'All severities' },
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

const ENVIRONMENTS = [
  { value: '', label: 'All environments' },
  { value: 'production', label: 'Production' },
  { value: 'staging', label: 'Staging' },
  { value: 'development', label: 'Development' },
  { value: 'qa', label: 'QA' },
];

const STATUS_STYLES = {
  open: 'amber',
  investigating: 'violet',
  mitigated: 'cyan',
  resolved: 'emerald',
  closed: 'neutral',
};

const SEVERITY_STYLES = {
  critical: 'red',
  high: 'orange',
  medium: 'amber',
  low: 'blue',
};

function formatDate(value) {
  if (!value) return 'Unknown';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return 'Unknown';

  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatLabel(value) {
  if (!value) return 'Unknown';

  return value.charAt(0).toUpperCase() + value.slice(1);
}

function FilterSelect({ label, value, options, onChange }) {
  return (
    <div className="min-w-0 flex-1 space-y-1.5">
      <label className="block text-xs font-medium text-slate-400">
        {label}
      </label>

      <div className="relative">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-10 w-full appearance-none rounded-xl border border-white/10 bg-[#0A0D16] px-3 pr-9 text-sm text-slate-200 outline-none transition focus:border-[#7C5CFF] focus:ring-2 focus:ring-[#7C5CFF]/20"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
      </div>
    </div>
  );
}

function IncidentRow({ incident }) {
  return (
    <Link
      to={`/cases/${incident.id}`}
      className="group grid gap-3 rounded-xl border border-white/[0.06] bg-white/[0.015] p-4 transition hover:border-[#7C5CFF]/30 hover:bg-[#7C5CFF]/[0.045] sm:grid-cols-[minmax(0,1.6fr)_minmax(110px,0.8fr)_minmax(100px,0.7fr)_minmax(100px,0.7fr)_minmax(130px,0.9fr)_24px] sm:items-center"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-semibold text-white transition group-hover:text-[#C4B8FF]">
            {incident.title}
          </span>

          {incident.incident_key && (
            <span className="font-mono text-[10px] text-slate-500">
              {incident.incident_key}
            </span>
          )}
        </div>

        <p className="mt-1 truncate text-xs text-slate-400">
          {incident.service_name || 'Unknown service'}
          <span className="mx-1.5 text-slate-600">·</span>
          {formatLabel(incident.environment)}
        </p>
      </div>

      <div className="flex items-center justify-between gap-2 sm:block">
        <span className="text-xs text-slate-500 sm:hidden">Severity</span>
        <Badge tone={SEVERITY_STYLES[incident.severity] || 'neutral'}>
          {formatLabel(incident.severity)}
        </Badge>
      </div>

      <div className="flex items-center justify-between gap-2 sm:block">
        <span className="text-xs text-slate-500 sm:hidden">Status</span>
        <Badge tone={STATUS_STYLES[incident.status] || 'neutral'}>
          {formatLabel(incident.status)}
        </Badge>
      </div>

      <div className="flex items-center justify-between gap-2 sm:block">
        <span className="text-xs text-slate-500 sm:hidden">Environment</span>
        <span className="text-xs text-slate-300">
          {formatLabel(incident.environment)}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 sm:block">
        <span className="text-xs text-slate-500 sm:hidden">Created</span>
        <span className="text-xs text-slate-400">
          {formatDate(incident.created_at)}
        </span>
      </div>

      <ArrowRight className="hidden h-4 w-4 text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-[#A995FF] sm:block" />
    </Link>
  );
}

export function CasesPage() {
  const {
    activeOrganization,
    activeOrganizationId,
    activeOrganizationRole,
    loading: workspaceLoading,
  } = useOrg();

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [severity, setSeverity] = useState('');
  const [environment, setEnvironment] = useState('');
  const [page, setPage] = useState(1);

  const [incidents, setIncidents] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const canCreate = WRITABLE_ROLES.includes(activeOrganizationRole);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadIncidents = useCallback(
    async (signal) => {
      if (!activeOrganizationId) return;

      setLoading(true);
      setError('');

      try {
        const result = await listIncidents(
          {
            page,
            limit: PAGE_SIZE,
            ...(search ? { search } : {}),
            ...(status ? { status } : {}),
            ...(severity ? { severity } : {}),
            ...(environment ? { environment } : {}),
          },
          {
            orgId: activeOrganizationId,
            signal,
          }
        );

        if (signal.aborted) return;

        if (!result || !Array.isArray(result.incidents)) {
          throw new Error('The server returned an invalid incident list.');
        }

        setIncidents(result.incidents);
        setPagination({
          page: result.pagination?.page ?? page,
          limit: result.pagination?.limit ?? PAGE_SIZE,
          total: result.pagination?.total ?? result.incidents.length,
          totalPages: result.pagination?.totalPages ?? 0,
        });
      } catch (err) {
        if (signal.aborted || err?.name === 'AbortError') return;

        console.error('Incident list loading failed:', err);

        setIncidents([]);
        setError(
          err?.status === 401
            ? 'Your session may have expired. Please sign in again.'
            : err?.status === 403
              ? 'You do not have access to incidents in this workspace.'
              : err?.message || 'Unable to load incidents. Please try again.'
        );
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    },
    [
      activeOrganizationId,
      page,
      search,
      status,
      severity,
      environment,
    ]
  );

  useEffect(() => {
    const controller = new AbortController();

    if (activeOrganizationId) {
      loadIncidents(controller.signal);
    } else if (!workspaceLoading) {
      setIncidents([]);
      setPagination({
        page: 1,
        limit: PAGE_SIZE,
        total: 0,
        totalPages: 0,
      });
      setLoading(false);
    }

    return () => controller.abort();
  }, [activeOrganizationId, workspaceLoading, loadIncidents]);

  const hasFilters = Boolean(search || status || severity || environment);

  const activeFilterCount = useMemo(
    () => [status, severity, environment].filter(Boolean).length,
    [status, severity, environment]
  );

  function clearFilters() {
    setSearchInput('');
    setSearch('');
    setStatus('');
    setSeverity('');
    setEnvironment('');
    setPage(1);
  }

  const startItem =
    pagination.total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;

  const endItem = Math.min(page * PAGE_SIZE, pagination.total);

  const totalPages = Math.max(
    1,
    pagination.totalPages || Math.ceil(pagination.total / PAGE_SIZE)
  );

  if (workspaceLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#8B75FF]" />
        <span className="ml-3 text-sm text-slate-400">
          Loading workspace...
        </span>
      </div>
    );
  }

  if (!activeOrganizationId || !activeOrganization) {
    return (
      <Card glass>
        <CardContent className="py-12 text-center">
          <AlertCircle className="mx-auto mb-3 h-8 w-8 text-amber-400" />
          <h2 className="text-lg font-semibold text-white">
            No active workspace
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Select or create a workspace before viewing incidents.
          </p>
          <Link to="/dashboard" className="mt-5 inline-block">
            <Button variant="secondary">Return to Dashboard</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              All Incidents
            </h1>
            <Badge tone="violet">Incident Management</Badge>
          </div>

          <p className="mt-1 text-sm text-slate-400">
            Search, filter, and manage incidents across your workspace.
          </p>

          <p className="mt-2 text-xs text-slate-500">
            Workspace:{' '}
            <span className="text-slate-300">{activeOrganization.name}</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to="/dashboard">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4" />
              Dashboard
            </Button>
          </Link>

          {canCreate && (
            <Link to="/cases/new">
              <Button size="sm">
                <Plus className="h-4 w-4" />
                Create Incident
              </Button>
            </Link>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card glass>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Matching incidents
              </p>
              <p className="mt-2 text-3xl font-semibold text-white">
                {loading ? '—' : pagination.total}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Based on current search and filters
              </p>
            </div>
            <div className="rounded-xl border border-[#7C5CFF]/20 bg-[#7C5CFF]/10 p-3">
              <ClipboardList className="h-5 w-5 text-[#A995FF]" />
            </div>
          </CardContent>
        </Card>

        <Card glass>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Current page
              </p>
              <p className="mt-2 text-3xl font-semibold text-white">
                {loading ? '—' : `${page} / ${totalPages}`}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {loading
                  ? 'Loading records'
                  : `${startItem}–${endItem} records displayed`}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
              <Clock3 className="h-5 w-5 text-slate-300" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card glass>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-[#8B75FF]" />
                Search and filters
              </CardTitle>
              <CardDescription>
                Filters are applied on the server to the active workspace.
              </CardDescription>
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B9A9FF] transition hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
                Clear filters
              </button>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <Input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search by incident title, service, or keyword..."
              className="pl-10"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FilterSelect
              label="Status"
              value={status}
              options={STATUSES}
              onChange={(value) => {
                setStatus(value);
                setPage(1);
              }}
            />

            <FilterSelect
              label="Severity"
              value={severity}
              options={SEVERITIES}
              onChange={(value) => {
                setSeverity(value);
                setPage(1);
              }}
            />

            <FilterSelect
              label="Environment"
              value={environment}
              options={ENVIRONMENTS}
              onChange={(value) => {
                setEnvironment(value);
                setPage(1);
              }}
            />
          </div>

          {(activeFilterCount > 0 || search) && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500">Active filters:</span>
              {search && <Badge tone="violet">Search: {search}</Badge>}
              {status && <Badge tone="violet">{formatLabel(status)}</Badge>}
              {severity && <Badge tone="violet">{formatLabel(severity)}</Badge>}
              {environment && (
                <Badge tone="violet">{formatLabel(environment)}</Badge>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card glass>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Incident records</CardTitle>
              <CardDescription>
                Select an incident to inspect details and update its status.
              </CardDescription>
            </div>

            <Button
              variant="secondary"
              size="sm"
              disabled={loading}
              onClick={() => {
                const controller = new AbortController();
                loadIncidents(controller.signal);
              }}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {error ? (
            <div className="rounded-xl border border-red-500/25 bg-red-500/[0.07] p-6 text-center">
              <AlertCircle className="mx-auto mb-3 h-7 w-7 text-red-400" />
              <h3 className="font-medium text-white">Unable to load incidents</h3>
              <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">
                {error}
              </p>
              <Button
                size="sm"
                className="mt-4"
                onClick={() => {
                  const controller = new AbortController();
                  loadIncidents(controller.signal);
                }}
              >
                <RefreshCw className="h-4 w-4" />
                Try again
              </Button>
            </div>
          ) : loading ? (
            <div className="flex min-h-52 flex-col items-center justify-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#8B75FF]" />
              <p className="mt-3 text-sm text-slate-400">
                Loading incident records...
              </p>
            </div>
          ) : incidents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 px-5 py-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-white/[0.035]">
                <ClipboardList className="h-6 w-6 text-slate-500" />
              </div>

              <h3 className="mt-4 font-semibold text-white">
                {hasFilters ? 'No matching incidents' : 'No incidents yet'}
              </h3>

              <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
                {hasFilters
                  ? 'Try changing your search or clearing some filters.'
                  : 'Create your first incident to begin tracking and investigating operational issues.'}
              </p>

              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {hasFilters && (
                  <Button variant="secondary" size="sm" onClick={clearFilters}>
                    <X className="h-4 w-4" />
                    Clear filters
                  </Button>
                )}

                {!hasFilters && canCreate && (
                  <Link to="/cases/new">
                    <Button size="sm">
                      <Plus className="h-4 w-4" />
                      Create first incident
                    </Button>
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="mb-3 hidden grid-cols-[minmax(0,1.6fr)_minmax(110px,0.8fr)_minmax(100px,0.7fr)_minmax(100px,0.7fr)_minmax(130px,0.9fr)_24px] gap-3 px-4 text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:grid">
                <span>Incident / Service</span>
                <span>Severity</span>
                <span>Status</span>
                <span>Environment</span>
                <span>Created</span>
                <span />
              </div>

              <div className="space-y-2">
                {incidents.map((incident) => (
                  <IncidentRow key={incident.id} incident={incident} />
                ))}
              </div>

              <div className="mt-5 flex flex-col justify-between gap-3 border-t border-white/[0.07] pt-4 sm:flex-row sm:items-center">
                <p className="text-xs text-slate-500">
                  Showing{' '}
                  <span className="font-medium text-slate-300">{startItem}–{endItem}</span>
                  {' '}of{' '}
                  <span className="font-medium text-slate-300">{pagination.total}</span>
                  {' '}incidents
                </p>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((previous) => Math.max(1, previous - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </Button>

                  <span className="min-w-16 text-center text-xs text-slate-400">
                    Page {page} of {totalPages}
                  </span>

                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={page >= totalPages || loading}
                    onClick={() => setPage((previous) => previous + 1)}
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex items-start gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#8B75FF]" />
        <p className="text-xs leading-relaxed text-slate-500">
          Incident data is requested using the active organization context.
          Backend authentication, membership checks, and database row-level
          security remain the source of authorization.
        </p>
      </div>
    </div>
  );
}

export default CasesPage;
