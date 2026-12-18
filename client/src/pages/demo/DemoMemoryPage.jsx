
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Brain,
  Clock,
  ArrowRight,
  BookOpen,
  ShieldAlert,
  CheckCircle2,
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

import { useDemo } from '../../context/DemoContext';

function formatDate(value) {
  if (!value) return 'Unknown';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return 'Unknown';

  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export default function DemoMemoryPage() {
  const { state, workspace, isActive, loading, refreshWorkspace } = useDemo();

  const memories = useMemo(() => {
    return [...(state?.memory || [])].sort(
      (a, b) =>
        new Date(b.retained_at || 0).getTime() -
        new Date(a.retained_at || 0).getTime()
    );
  }, [state]);

  const incidents = state?.incidents || [];

  const incidentMap = useMemo(
    () => new Map(incidents.map((incident) => [incident.id, incident])),
    [incidents]
  );

  if (!isActive) {
    return (
      <Card glass>
        <CardContent className="p-6">
          <h2 className="font-semibold text-white">Demo session unavailable</h2>
          <p className="mt-2 text-sm text-slate-400">
            Start a new demo session to view engineering memory.
          </p>
          <Link to="/demo/start">
            <Button className="mt-4">Start demo</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Brain className="h-6 w-6 text-violet-300" />
            <h1 className="text-2xl font-semibold text-white">
              Engineering Memory
            </h1>
          </div>
          <p className="mt-2 text-sm text-slate-400">
            Review lessons retained from verified incident resolutions.
          </p>
        </div>

        <Button
          size="sm"
          variant="secondary"
          disabled={loading}
          onClick={refreshWorkspace}
        >
          Refresh memory
        </Button>
      </div>

      <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.05] p-4">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
          <div>
            <p className="font-medium text-amber-200">
              Isolated demo memory
            </p>
            <p className="mt-1 text-sm leading-6 text-slate-400">
              These entries demonstrate the memory-retention workflow in an
              isolated judge workspace. Their status is illustrative; they
              do not establish a live connection to the Vectorize Hindsight
              provider.
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card glass>
          <CardContent className="p-5">
            <p className="text-sm text-slate-400">Retained lessons</p>
            <p className="mt-2 text-3xl font-semibold text-white">
              {memories.length}
            </p>
          </CardContent>
        </Card>

        <Card glass>
          <CardContent className="p-5">
            <p className="text-sm text-slate-400">Verified resolutions</p>
            <p className="mt-2 text-3xl font-semibold text-white">
              {state?.resolutions?.filter(
                (item) => item.status === 'verified'
              ).length ?? 0}
            </p>
          </CardContent>
        </Card>

        <Card glass>
          <CardContent className="p-5">
            <p className="text-sm text-slate-400">Demo incidents</p>
            <p className="mt-2 text-3xl font-semibold text-white">
              {incidents.length}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card glass>
        <CardHeader>
          <CardTitle>Retained engineering knowledge</CardTitle>
          <CardDescription>
            Lessons recorded after a resolution has been verified.
          </CardDescription>
        </CardHeader>

        <CardContent>
          {memories.length === 0 ? (
            <div className="py-12 text-center">
              <BookOpen className="mx-auto h-10 w-10 text-slate-500" />
              <h3 className="mt-4 font-medium text-white">
                No retained lessons yet
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
                Investigate an incident, confirm its root cause, record the
                resolution, verify it, and retain the lesson.
              </p>
              <Link to="/demo/cases" className="mt-5 inline-flex">
                <Button>
                  Explore incidents
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {memories.map((memory) => {
                const incident = incidentMap.get(memory.incident_id);

                return (
                  <div
                    key={memory.id}
                    className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <div className="rounded-lg bg-violet-500/10 p-2">
                          <Brain className="h-5 w-5 text-violet-300" />
                        </div>
                        <div>
                          <p className="font-medium text-white">
                            {incident?.title || 'Retained incident lesson'}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {incident?.service || 'Unknown service'}
                            {incident?.incident_key
                              ? ` · ${incident.incident_key}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      <Badge tone="violet">
                        {memory.status || 'illustrative'}
                      </Badge>
                    </div>

                    <div className="mt-4 rounded-lg bg-black/20 p-4">
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Retained lesson
                      </p>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-300">
                        {memory.lesson}
                      </p>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
                      <span className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" />
                        {formatDate(memory.retained_at)}
                      </span>
                      <span>
                        Source: {memory.source || 'Demo workspace'}
                      </span>
                    </div>

                    {incident && (
                      <Link
                        to={`/demo/cases/${incident.id}`}
                        className="mt-4 inline-flex items-center gap-2 text-sm text-violet-300 hover:text-violet-200"
                      >
                        View incident
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex items-start gap-3 rounded-xl border border-white/[0.07] p-4">
        <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-400" />
        <div>
          <p className="text-sm font-medium text-slate-200">
            Memory retention workflow
          </p>
          <p className="mt-1 text-sm text-slate-400">
            Incident evidence → Root-cause hypothesis → Verified resolution
            → Retained lesson.
          </p>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Workspace: {workspace?.id || 'Unavailable'}
      </p>
    </div>
  );
}
