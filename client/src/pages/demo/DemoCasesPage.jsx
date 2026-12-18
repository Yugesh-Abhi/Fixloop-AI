import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Loader2,
  Plus,
  RefreshCw,
  Search,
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

import { useDemo } from '../../context/DemoContext';
import { demoApiClient } from '../../services/demoApiClient';

const PAGE_SIZE = 10;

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

const STATUS_TONES = {
  open: 'amber',
  investigating: 'violet',
  mitigated: 'cyan',
  resolved: 'emerald',
  closed: 'neutral',
};

const SEVERITY_TONES = {
  critical: 'red',
  high: 'orange',
  medium: 'amber',
  low: 'blue',
};

function formatLabel(value) {
  if (!value) return 'Unknown';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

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

function FilterSelect({ label, value, options, onChange }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <label className="block text-xs font-medium text-slate-400">
        {label}
      </label>

      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full rounded-xl border border-white/10 bg-[#0A0D16] px-3 text-sm text-slate-200 outline-none focus:border-[#7C5CFF] focus:ring-2 focus:ring-[#7C5CFF]/20"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function IncidentRow({ incident }) {
  return (
    <Link
      to={`/demo/cases/${incident.id}`}
      className="group grid gap-3 rounded-xl border border-white/[0.06] bg-white/[0.015] p-4 transition hover:border-[#7C5CFF]/30 hover:bg-[#7C5CFF]/[0.045] sm:grid-cols-[minmax(0,1.6fr)_100px_110px_100px_130px_20px] sm:items-center"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-semibold text-white group-hover:text-[#C4B8FF]">
            {incident.title}
          </span>

          {incident.incident_key && (
            <span className="font-mono text-[10px] text-slate-500">
              {incident.incident_key}
            </span>
          )}
        </div>

        <p className="mt-1 truncate text-xs text-slate-400">
          {incident.service || 'Unknown service'}
          <span className="mx-1.5 text-slate-600">·</span>
          {formatLabel(incident.environment)}
        </p>
      </div>

      <div className="flex items-center justify-between sm:block">
        <span className="text-xs text-slate-500 sm:hidden">Severity</span>
        <Badge tone={SEVERITY_TONES[incident.severity] || 'neutral'}>
          {formatLabel(incident.severity)}
        </Badge>
      </div>

      <div className="flex items-center justify-between sm:block">
        <span className="text-xs text-slate-500 sm:hidden">Status</span>
        <Badge tone={STATUS_TONES[incident.status] || 'neutral'}>
          {formatLabel(incident.status)}
        </Badge>
      </div>

      <span className="text-xs text-slate-300">
        {formatLabel(incident.environment)}
      </span>

      <span className="text-xs text-slate-400">
        {formatDate(incident.reported_at)}
      </span>

      <ArrowRight className="hidden h-4 w-4 text-slate-600 group-hover:text-violet-300 sm:block" />
    </Link>
  );
}

export default function DemoCasesPage() {
  const { token } = useDemo();

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [severity, setSeverity] = useState('');
  const [environment, setEnvironment] = useState('');
  const [page, setPage] = useState(1);

  const [incidents, setIncidents] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    totalPages: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadIncidents = useCallback(
    async (signal) => {
      if (!token) return;

      setLoading(true);
      setError('');

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(PAGE_SIZE),
        });

        if (search) params.set('search', search);
        if (status) params.set('status', status);
        if (severity) params.set('severity', severity);
        if (environment) params.set('environment', environment);

        const response = await demoApiClient.get(
          `/incidents?${params.toString()}`,
          token,
          { signal }
        );

        if (signal.aborted) return;

        const result = response?.data;

        if (!result || !Array.isArray(result.incidents)) {
          throw new Error('The server returned an invalid incident list.');
        }

        setIncidents(result.incidents);
        setPagination({
          total: result.pagination?.total ?? result.incidents.length,
          totalPages: result.pagination?.totalPages ?? 1,
        });
      } catch (err) {
        if (signal.aborted || err?.status === 499) return;

        console.error('Demo incident loading failed:', err);
        setIncidents([]);
        setError(err?.message || 'Unable to load demo incidents.');
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    },
    [token, page, search, status, severity, environment]
  );

  useEffect(() => {
    const controller = new AbortController();

    loadIncidents(controller.signal);

    return () => controller.abort();
  }, [loadIncidents]);

  function clearFilters() {
    setSearchInput('');
    setSearch('');
    setStatus('');
    setSeverity('');
    setEnvironment('');
    setPage(1);
  }

  const hasFilters = Boolean(
    search || status || severity || environment
  );

  const totalPages = Math.max(1, pagination.totalPages || 1);
  const startItem = pagination.total === 0
    ? 0
    : (page - 1) * PAGE_SIZE + 1;
  const endItem = Math.min(page * PAGE_SIZE, pagination.total);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              All Incidents
            </h1>
            <Badge tone="violet">Demo Workspace</Badge>
          </div>

          <p className="mt-1 text-sm text-slate-400">
            Search, filter and investigate incidents in your isolated demo environment.
          </p>
        </div>

        <Link to="/demo/cases/new">
          <Button size="sm">
            <Plus className="h-4 w-4" />
            Create Incident
          </Button>
        </Link>
      </div>

      <Card glass>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Search className="h-4 w-4 text-violet-300" />
            Search and filters
          </CardTitle>
          <CardDescription>
            Find incidents by keyword, status, severity or environment.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />

            <Input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search incidents or services..."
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

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 text-xs text-violet-300 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              Clear all filters
            </button>
          )}
        </CardContent>
      </Card>

      <Card glass>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Incident records</CardTitle>
              <CardDescription>
                Select an incident to open its investigation workspace.
              </CardDescription>
            </div>

            <Button
              size="sm"
              variant="secondary"
              disabled={loading}
              onClick={() => loadIncidents(new AbortController().signal)}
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
              <h3 className="font-medium text-white">
                Unable to load incidents
              </h3>
              <p className="mt-2 text-sm text-slate-400">{error}</p>

              <Button
                size="sm"
                className="mt-4"
                onClick={() => loadIncidents(new AbortController().signal)}
              >
                Try again
              </Button>
            </div>
          ) : loading ? (
            <div className="flex min-h-52 flex-col items-center justify-center">
              <Loader2 className="h-7 w-7 animate-spin text-violet-400" />
              <p className="mt-3 text-sm text-slate-400">
                Loading incidents...
              </p>
            </div>
          ) : incidents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 px-5 py-12 text-center">
              <ClipboardList className="mx-auto h-8 w-8 text-slate-500" />

              <h3 className="mt-4 font-semibold text-white">
                {hasFilters ? 'No matching incidents' : 'No incidents found'}
              </h3>

              <p className="mt-2 text-sm text-slate-400">
                {hasFilters
                  ? 'Try changing your filters or search terms.'
                  : 'Create an incident to start an investigation.'}
              </p>

              <div className="mt-5 flex justify-center gap-2">
                {hasFilters && (
                  <Button variant="secondary" size="sm" onClick={clearFilters}>
                    Clear filters
                  </Button>
                )}

                <Link to="/demo/cases/new">
                  <Button size="sm">
                    <Plus className="h-4 w-4" />
                    Create Incident
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-3 hidden grid-cols-[minmax(0,1.6fr)_100px_110px_100px_130px_20px] gap-3 px-4 text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:grid">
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
                  Showing {startItem}–{endItem} of {pagination.total} incidents
                </p>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={page <= 1}
                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </Button>

                  <span className="text-xs text-slate-400">
                    {page} / {totalPages}
                  </span>

                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={page >= totalPages}
                    onClick={() => setPage((value) => value + 1)}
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
    </div>
  );
}