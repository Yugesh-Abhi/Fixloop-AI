
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Database,
  LogOut,
  RefreshCw,
  ShieldCheck,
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
  if (!value) return 'Not available';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return 'Not available';

  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export default function DemoSettingsPage() {
  const navigate = useNavigate();

  const {
    token,
    workspace,
    state,
    loading,
    isActive,
    resetWorkspace,
    clearDemo,
  } = useDemo();

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const incidents = state?.incidents || [];
  const observations = state?.observations || [];
  const hypotheses = state?.hypotheses || [];
  const memories = state?.memory || [];

  const handleReset = async () => {
    const confirmed = window.confirm(
      'Reset the demo workspace? All changes made during this demo session will be replaced with the original sample data.'
    );

    if (!confirmed) return;

    setError('');
    setMessage('');

    try {
      await resetWorkspace();
      setMessage('Demo workspace successfully restored to its original sample data.');
    } catch (err) {
      setError(err.message || 'Unable to reset the demo workspace.');
    }
  };

  const handleEndSession = () => {
    const confirmed = window.confirm(
      'End this demo session? You will need to start a new demo session to continue.'
    );

    if (!confirmed) return;

    clearDemo();
    navigate('/demo/start', { replace: true });
  };

  if (!isActive) {
    return (
      <Card glass>
        <CardContent className="p-6">
          <h2 className="font-semibold text-white">
            Demo session unavailable
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Start a new demo session to access workspace settings.
          </p>
          <Link to="/demo/start">
            <Button className="mt-4">Start demo</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/demo/dashboard"
            className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to overview
          </Link>

          <h1 className="mt-3 text-2xl font-semibold text-white">
            Demo workspace settings
          </h1>

          <p className="mt-1 text-sm text-slate-400">
            Manage your isolated judge environment and session.
          </p>
        </div>

        <Badge tone="emerald">Isolated demo environment</Badge>
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-4 text-sm text-emerald-300">
          {message}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/[0.06] p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      <Card glass>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-violet-400/20 bg-violet-500/10 p-2">
              <ShieldCheck className="h-5 w-5 text-violet-300" />
            </div>
            <div>
              <CardTitle>Workspace information</CardTitle>
              <CardDescription>
                Details about the current isolated demo session.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-white/[0.07] p-4">
              <p className="text-xs text-slate-500">Workspace ID</p>
              <p className="mt-2 break-all font-mono text-sm text-slate-200">
                {workspace?.id || 'Unavailable'}
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.07] p-4">
              <p className="text-xs text-slate-500">Session status</p>
              <div className="mt-2">
                <Badge tone="emerald">Active</Badge>
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.07] p-4">
              <p className="text-xs text-slate-500">Created</p>
              <p className="mt-2 text-sm text-slate-200">
                {formatDate(workspace?.createdAt)}
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.07] p-4">
              <p className="text-xs text-slate-500">Last updated</p>
              <p className="mt-2 text-sm text-slate-200">
                {formatDate(workspace?.updatedAt)}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.05] p-4">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <div>
              <p className="text-sm font-medium text-amber-200">
                Demo session expiry
              </p>
              <p className="mt-1 text-sm text-slate-400">
                {formatDate(workspace?.expiresAt)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                This demo workspace has a limited session lifetime.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card glass>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-cyan-400/20 bg-cyan-500/10 p-2">
              <Database className="h-5 w-5 text-cyan-300" />
            </div>
            <div>
              <CardTitle>Workspace data</CardTitle>
              <CardDescription>
                Current records stored in this isolated demo workspace.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Incidents', value: incidents.length },
              { label: 'Observations', value: observations.length },
              { label: 'Hypotheses', value: hypotheses.length },
              { label: 'Retained memories', value: memories.length },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-white/[0.07] p-4"
              >
                <p className="text-2xl font-semibold text-white">
                  {item.value}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {item.label}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card glass>
        <CardHeader>
          <CardTitle>Demo environment controls</CardTitle>
          <CardDescription>
            Actions affect this demo workspace, not your normal account.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-col gap-4 rounded-xl border border-white/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-medium text-white">
                Reset workspace data
              </h3>
              <p className="mt-1 text-sm text-slate-400">
                Restore the original sample incidents, observations, hypotheses and memory.
              </p>
            </div>

            <Button
              variant="secondary"
              disabled={loading}
              onClick={handleReset}
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              Reset workspace
            </Button>
          </div>

          <div className="flex flex-col gap-4 rounded-xl border border-red-500/20 bg-red-500/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-medium text-white">
                End demo session
              </h3>
              <p className="mt-1 text-sm text-slate-400">
                Clear the current session from this browser and return to demo entry.
              </p>
            </div>

            <Button
              variant="secondary"
              disabled={loading}
              onClick={handleEndSession}
            >
              <LogOut className="mr-2 h-4 w-4" />
              End session
            </Button>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.04] p-4">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <p className="text-xs leading-5 text-slate-400">
              Resetting replaces the current demo data with sample data. Ending the session clears the in-memory session token. Neither action deletes or modifies your normal FixLoop account.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
