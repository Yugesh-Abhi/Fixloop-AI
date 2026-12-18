
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  Lightbulb,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Brain,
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

const OBSERVATION_TYPES = [
  { value: 'log_snippet', label: 'Log snippet' },
  { value: 'stack_trace', label: 'Stack trace' },
  { value: 'metric_anomaly', label: 'Metric anomaly' },
  { value: 'deploy_diff', label: 'Deployment diff' },
  { value: 'user_note', label: 'Engineering note' },
];

const STATUS_TONES = {
  open: 'amber',
  investigating: 'violet',
  mitigated: 'cyan',
  resolved: 'emerald',
  closed: 'neutral',
  proposed: 'blue',
  testing: 'violet',
  confirmed: 'emerald',
  disproven: 'red',
  abandoned: 'neutral',
  pending_verification: 'amber',
  verified: 'emerald',
  rejected: 'red',
};

function label(value) {
  if (!value) return 'Unknown';

  return value
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function formatDate(value) {
  if (!value) return 'Unknown';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return 'Unknown';

  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function StatusBadge({ value }) {
  return (
    <Badge tone={STATUS_TONES[value] || 'neutral'}>
      {label(value)}
    </Badge>
  );
}

function SectionTitle({ icon: Icon, title, description }) {
  return (
    <div className="flex items-start gap-3">
      <div className="rounded-xl border border-violet-400/20 bg-violet-500/10 p-2">
        <Icon className="h-5 w-5 text-violet-300" />
      </div>

      <div>
        <h2 className="font-semibold text-white">{title}</h2>
        <p className="mt-1 text-sm text-slate-400">{description}</p>
      </div>
    </div>
  );
}

export default function DemoCaseDetailPage() {
  const { caseId } = useParams();
  const { token, isActive } = useDemo();

  const [incident, setIncident] = useState(null);
  const [observations, setObservations] = useState([]);
  const [hypotheses, setHypotheses] = useState([]);
  const [history, setHistory] = useState([]);
  const [resolution, setResolution] = useState(null);
  const [memory, setMemory] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);

  const [observationType, setObservationType] = useState('log_snippet');
  const [observationContent, setObservationContent] = useState('');

  const [hypothesisStatement, setHypothesisStatement] = useState('');
  const [hypothesisEvidence, setHypothesisEvidence] = useState('');

  const [rootCause, setRootCause] = useState('');
  const [resolutionSteps, setResolutionSteps] = useState('');
  const [preventiveActions, setPreventiveActions] = useState('');

  const [verificationNote, setVerificationNote] = useState('');

  const loadIncident = useCallback(async (signal) => {
    if (!token || !caseId) return;

    setLoading(true);
    setError('');

    try {
      const response = await demoApiClient.get(
        `/incidents/${encodeURIComponent(caseId)}`,
        token,
        { signal }
      );

      if (signal.aborted) return;

      const data = response?.data;

      if (!data?.incident) {
        throw new Error('The server returned incomplete incident details.');
      }

      setIncident(data.incident);
      setObservations(data.observations || []);
      setHypotheses(data.hypotheses || []);
      setHistory(data.history || []);
      setResolution(data.resolution || null);

      const retainedMemory = (data.memory || []).find(
        (item) => item.resolution_id === data.resolution?.id
      );

      setMemory(retainedMemory || null);
    } catch (err) {
      if (signal.aborted || err?.status === 499) return;

      console.error('Demo incident details failed:', err);
      setError(err.message || 'Unable to load incident details.');
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [token, caseId]);

  useEffect(() => {
    const controller = new AbortController();

    loadIncident(controller.signal);

    return () => controller.abort();
  }, [loadIncident]);

  const refresh = async () => {
    const controller = new AbortController();
    await loadIncident(controller.signal);
  };

  const runAction = async (action) => {
    if (!token || saving) return;

    setSaving(true);
    setActionError('');

    try {
      await action();
      await refresh();
    } catch (err) {
      console.error('Demo investigation action failed:', err);
      setActionError(err.message || 'The action could not be completed.');
    } finally {
      setSaving(false);
    }
  };

  const addObservation = async (event) => {
    event.preventDefault();

    if (!observationContent.trim()) return;

    await runAction(async () => {
      await demoApiClient.post(
        `/incidents/${caseId}/observations`,
        {
          observation_type: observationType,
          content: observationContent.trim(),
        },
        token
      );

      setObservationContent('');
    });
  };

  const addHypothesis = async (event) => {
    event.preventDefault();

    if (hypothesisStatement.trim().length < 4) return;

    await runAction(async () => {
      await demoApiClient.post(
        `/incidents/${caseId}/hypotheses`,
        {
          statement: hypothesisStatement.trim(),
          evidence_summary: hypothesisEvidence.trim() || null,
        },
        token
      );

      setHypothesisStatement('');
      setHypothesisEvidence('');
    });
  };

  const updateHypothesis = async (hypothesisId, status) => {
    await runAction(async () => {
      await demoApiClient.patch(
        `/incidents/${caseId}/hypotheses/${hypothesisId}`,
        { status },
        token
      );
    });
  };

  const createResolution = async (event) => {
    event.preventDefault();

    const confirmedHypothesis = hypotheses.find(
      (item) => item.status === 'confirmed'
    );

    if (!confirmedHypothesis) {
      setActionError('Confirm a hypothesis before recording a resolution.');
      return;
    }

    await runAction(async () => {
      await demoApiClient.post(
        `/incidents/${caseId}/resolution`,
        {
          root_cause: rootCause.trim(),
          resolution_steps: resolutionSteps.trim(),
          preventive_actions: preventiveActions.trim() || null,
          confirmed_hypothesis_id: confirmedHypothesis.id,
        },
        token
      );

      setRootCause('');
      setResolutionSteps('');
      setPreventiveActions('');
    });
  };

  const verifyResolution = async (status) => {
    if (!resolution?.id) return;

    await runAction(async () => {
      await demoApiClient.post(
        `/incidents/${caseId}/resolution/${resolution.id}/verify`,
        { verification_status: status },
        token
      );
    });
  };

  const retainResolution = async () => {
    if (!resolution?.id) return;

    await runAction(async () => {
      const response = await demoApiClient.post(
        `/incidents/${caseId}/resolution/${resolution.id}/retain`,
        {},
        token
      );

      setMemory(response?.data?.memory || null);
    });
  };

  if (!isActive) {
    return (
      <Card glass>
        <CardContent className="p-6">
          <h2 className="font-semibold text-white">Demo session unavailable</h2>
          <p className="mt-2 text-sm text-slate-400">
            Start a new demo session to continue investigating.
          </p>
          <Link to="/demo/start">
            <Button className="mt-4">Start demo</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-64 flex-col items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-violet-400" />
        <p className="mt-3 text-sm text-slate-400">
          Loading investigation workspace...
        </p>
      </div>
    );
  }

  if (error || !incident) {
    return (
      <Card glass>
        <CardContent className="p-6 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-red-400" />
          <h2 className="mt-3 font-semibold text-white">
            Unable to load incident
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            {error || 'Incident not found.'}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Button onClick={refresh}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Retry
            </Button>
            <Link to="/demo/cases">
              <Button variant="secondary">Back to incidents</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  const confirmedHypothesis = hypotheses.find(
    (item) => item.status === 'confirmed'
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/demo/cases"
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to incidents
        </Link>

        <Button
          size="sm"
          variant="secondary"
          disabled={saving}
          onClick={refresh}
        >
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh investigation
        </Button>
      </div>

      <Card glass>
        <CardContent className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="violet">Demo incident</Badge>
                <StatusBadge value={incident.status} />
              </div>

              <h1 className="mt-3 text-2xl font-semibold text-white">
                {incident.title}
              </h1>

              <p className="mt-2 text-sm text-slate-400">
                {incident.service} · {label(incident.environment)} · Reported{' '}
                {formatDate(incident.reported_at)}
              </p>
            </div>

            <StatusBadge value={incident.severity} />
          </div>

          <div className="mt-6 rounded-xl border border-white/[0.07] bg-black/10 p-4">
            <h3 className="text-sm font-semibold text-slate-200">
              Initial incident summary
            </h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-400">
              {incident.symptom}
            </p>

            {incident.deployment_ref && (
              <p className="mt-3 text-xs text-slate-500">
                Deployment: {incident.deployment_ref}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {actionError && (
        <div className="flex items-start gap-2 rounded-xl border border-red-500/25 bg-red-500/[0.07] p-4 text-sm text-red-300">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{actionError}</span>
          <button
            type="button"
            className="ml-auto text-xs underline"
            onClick={() => setActionError('')}
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Card glass>
          <CardHeader>
            <SectionTitle
              icon={FileText}
              title="Evidence & observations"
              description="Collect the technical signals needed for root-cause analysis."
            />
          </CardHeader>

          <CardContent className="space-y-5">
            <form onSubmit={addObservation} className="space-y-3">
              <select
                value={observationType}
                onChange={(event) => setObservationType(event.target.value)}
                className="h-10 w-full rounded-xl border border-white/10 bg-[#0A0D16] px-3 text-sm text-white"
              >
                {OBSERVATION_TYPES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>

              <textarea
                value={observationContent}
                onChange={(event) => setObservationContent(event.target.value)}
                rows={4}
                maxLength={10000}
                placeholder="Paste logs, stack traces, metric observations or deployment changes..."
                className="w-full rounded-xl border border-white/10 bg-[#0A0D16] p-3 text-sm text-white outline-none focus:border-violet-500"
                required
              />

              <Button size="sm" type="submit" disabled={saving}>
                <Plus className="mr-2 h-4 w-4" />
                Add evidence
              </Button>
            </form>

            <div className="space-y-3">
              {observations.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 p-5 text-center text-sm text-slate-500">
                  No evidence has been added yet.
                </p>
              ) : observations.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge tone="blue">{label(item.observation_type || item.type)}</Badge>
                    <span className="text-xs text-slate-500">
                      {formatDate(item.created_at)}
                    </span>
                  </div>

                  <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-300">
                    {item.content}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card glass>
          <CardHeader>
            <SectionTitle
              icon={Lightbulb}
              title="Root-cause hypotheses"
              description="Propose possible causes and test them against collected evidence."
            />
          </CardHeader>

          <CardContent className="space-y-5">
            <form onSubmit={addHypothesis} className="space-y-3">
              <Input
                value={hypothesisStatement}
                onChange={(event) => setHypothesisStatement(event.target.value)}
                placeholder="e.g. Recent deployment introduced a database connection leak"
                maxLength={5000}
              />

              <textarea
                value={hypothesisEvidence}
                onChange={(event) => setHypothesisEvidence(event.target.value)}
                rows={3}
                maxLength={10000}
                placeholder="Supporting evidence or reasoning (optional)"
                className="w-full rounded-xl border border-white/10 bg-[#0A0D16] p-3 text-sm text-white outline-none focus:border-violet-500"
              />

              <Button size="sm" type="submit" disabled={saving}>
                <Plus className="mr-2 h-4 w-4" />
                Add hypothesis
              </Button>
            </form>

            <div className="space-y-3">
              {hypotheses.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 p-5 text-center text-sm text-slate-500">
                  No hypotheses created yet.
                </p>
              ) : hypotheses.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge value={item.status} />
                    <span className="text-xs text-slate-500">
                      {formatDate(item.created_at)}
                    </span>
                  </div>

                  <p className="mt-3 text-sm font-medium text-white">
                    {item.statement || item.title}
                  </p>

                  {item.evidence_summary && (
                    <p className="mt-2 whitespace-pre-wrap text-sm text-slate-400">
                      {item.evidence_summary}
                    </p>
                  )}

                  {item.failure_reason && (
                    <p className="mt-2 text-xs text-red-300">
                      Reason: {item.failure_reason}
                    </p>
                  )}

                  {['proposed', 'testing'].includes(item.status) && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {item.status === 'proposed' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={saving}
                          onClick={() => updateHypothesis(item.id, 'testing')}
                        >
                          Mark testing
                        </Button>
                      )}

                      <Button
                        size="sm"
                        disabled={saving}
                        onClick={() => updateHypothesis(item.id, 'confirmed')}
                      >
                        <CheckCircle2 className="mr-1.5 h-4 w-4" />
                        Confirm cause
                      </Button>

                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={saving}
                        onClick={() => {
                          const reason = window.prompt(
                            'Why is this hypothesis disproven?'
                          );

                          if (reason?.trim()) {
                            runAction(() =>
                              demoApiClient.patch(
                                `/incidents/${caseId}/hypotheses/${item.id}`,
                                {
                                  status: 'disproven',
                                  failure_reason: reason.trim(),
                                },
                                token
                              )
                            );
                          }
                        }}
                      >
                        Disprove
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card glass>
        <CardHeader>
          <SectionTitle
            icon={ShieldCheck}
            title="Resolution & verification"
            description="Record the corrective action and verify its outcome before retaining it."
          />
        </CardHeader>

        <CardContent className="space-y-5">
          {!resolution ? (
            <form onSubmit={createResolution} className="space-y-4">
              {!confirmedHypothesis ? (
                <p className="rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-4 text-sm text-amber-200">
                  Confirm a root-cause hypothesis first. A resolution must be linked to a confirmed hypothesis.
                </p>
              ) : (
                <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.05] p-4">
                  <p className="text-xs text-emerald-300">
                    Confirmed root-cause hypothesis
                  </p>
                  <p className="mt-1 text-sm text-white">
                    {confirmedHypothesis.statement || confirmedHypothesis.title}
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-200">
                  Confirmed root cause
                </label>
                <textarea
                  value={rootCause}
                  onChange={(event) => setRootCause(event.target.value)}
                  rows={3}
                  maxLength={10000}
                  required
                  placeholder="Explain the confirmed underlying cause..."
                  className="w-full rounded-xl border border-white/10 bg-[#0A0D16] p-3 text-sm text-white outline-none focus:border-violet-500"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-200">
                  Resolution steps
                </label>
                <textarea
                  value={resolutionSteps}
                  onChange={(event) => setResolutionSteps(event.target.value)}
                  rows={3}
                  maxLength={10000}
                  required
                  placeholder="Describe the corrective steps taken..."
                  className="w-full rounded-xl border border-white/10 bg-[#0A0D16] p-3 text-sm text-white outline-none focus:border-violet-500"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-200">
                  Preventive actions
                </label>
                <textarea
                  value={preventiveActions}
                  onChange={(event) => setPreventiveActions(event.target.value)}
                  rows={3}
                  maxLength={10000}
                  placeholder="Describe how recurrence will be prevented (optional)..."
                  className="w-full rounded-xl border border-white/10 bg-[#0A0D16] p-3 text-sm text-white outline-none focus:border-violet-500"
                />
              </div>

              <Button
                type="submit"
                disabled={saving || !confirmedHypothesis}
              >
                <ShieldCheck className="mr-2 h-4 w-4" />
                Record resolution
              </Button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-semibold text-white">
                  Recorded resolution
                </h3>
                <StatusBadge value={resolution.status} />
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-xl border border-white/[0.07] p-4 md:col-span-1">
                  <p className="text-xs text-slate-500">Root cause</p>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-200">
                    {resolution.root_cause}
                  </p>
                </div>

                <div className="rounded-xl border border-white/[0.07] p-4 md:col-span-1">
                  <p className="text-xs text-slate-500">Resolution steps</p>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-200">
                    {resolution.resolution_steps}
                  </p>
                </div>

                <div className="rounded-xl border border-white/[0.07] p-4 md:col-span-1">
                  <p className="text-xs text-slate-500">Preventive actions</p>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-200">
                    {resolution.preventive_actions || 'Not provided'}
                  </p>
                </div>
              </div>

              {resolution.status === 'pending_verification' && (
                <div className="space-y-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.04] p-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-amber-200">
                    <Clock className="h-4 w-4" />
                    Verification required
                  </div>

                  <p className="text-sm text-slate-400">
                    Verify whether the corrective action resolved the incident.
                  </p>

                  <Input
                    value={verificationNote}
                    onChange={(event) => setVerificationNote(event.target.value)}
                    placeholder="Optional local note about verification"
                  />

                  <div className="flex flex-wrap gap-2">
                    <Button
                      disabled={saving}
                      onClick={() => verifyResolution('verified')}
                    >
                      <CheckCircle2 className="mr-2 h-4 w-4" />
                      Verify resolution
                    </Button>

                    <Button
                      variant="secondary"
                      disabled={saving}
                      onClick={() => verifyResolution('rejected')}
                    >
                      Reject resolution
                    </Button>
                  </div>
                </div>
              )}

              {resolution.status === 'verified' && (
                <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.05] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-emerald-300">
                        <CheckCircle2 className="mr-2 inline h-4 w-4" />
                        Resolution verified
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        Verified {formatDate(resolution.verified_at)}
                      </p>
                    </div>

                    {!memory && (
                      <Button disabled={saving} onClick={retainResolution}>
                        <Brain className="mr-2 h-4 w-4" />
                        Retain in demo memory
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {resolution.status === 'rejected' && (
                <p className="rounded-xl border border-red-400/20 bg-red-400/[0.05] p-4 text-sm text-red-300">
                  This resolution was rejected. Review the evidence and create a new investigation path.
                </p>
              )}

              {memory && (
                <div className="rounded-xl border border-violet-400/20 bg-violet-400/[0.05] p-4">
                  <div className="flex items-center gap-2 font-medium text-violet-200">
                    <Brain className="h-5 w-5" />
                    Retained demo memory
                  </div>
                  <p className="mt-2 text-sm text-slate-300">
                    {memory.lesson}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Badge tone="violet">{memory.status}</Badge>
                    <span className="text-xs text-slate-500">
                      {memory.source}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-amber-300">
                    Illustrative demo memory. This does not confirm live Hindsight provider integration.
                  </p>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card glass>
        <CardHeader>
          <SectionTitle
            icon={Clock}
            title="Investigation timeline"
            description="A chronological record of changes made to this incident."
          />
        </CardHeader>

        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">
              No investigation history available.
            </p>
          ) : (
            <div className="space-y-4">
              {history.map((item) => (
                <div key={item.id} className="flex gap-3">
                  <div className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-violet-400" />
                  <div className="min-w-0 flex-1 border-b border-white/[0.06] pb-3">
                    <p className="text-sm text-slate-200">
                      {item.description}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {label(item.event_type)} · {formatDate(item.created_at)}
                      {item.actor_name ? ` · ${item.actor_name}` : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {saving && (
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Saving investigation changes...
        </div>
      )}
    </div>
  );
}
