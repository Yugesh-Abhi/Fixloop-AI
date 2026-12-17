
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  FolderPlus,
  AlertCircle,
  Loader2,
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
import { Input } from '../../components/ui/Input';

import { useOrg } from '../../context/OrgContext';
import { createIncident } from '../../services/incidentService';

const INITIAL_FORM = {
  title: '',
  service_name: '',
  environment: 'production',
  severity: 'medium',
  summary: '',
  deployment_ref: '',
};

const WRITABLE_ROLES = ['owner', 'admin', 'engineer'];

export function NewCasePage() {
  const navigate = useNavigate();

  const {
    activeOrganization,
    activeOrganizationId,
    activeOrganizationRole,
    loading: workspaceLoading,
  } = useOrg();

  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const canCreate = WRITABLE_ROLES.includes(activeOrganizationRole);

  function updateField(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    setErrors((previous) => ({
      ...previous,
      [name]: '',
    }));

    setSubmitError('');
  }

  function validateForm() {
    const nextErrors = {};

    if (form.title.trim().length < 4) {
      nextErrors.title = 'Title must contain at least 4 characters.';
    } else if (form.title.trim().length > 200) {
      nextErrors.title = 'Title cannot exceed 200 characters.';
    }

    if (!form.service_name.trim()) {
      nextErrors.service_name = 'Affected service is required.';
    } else if (form.service_name.trim().length > 100) {
      nextErrors.service_name = 'Service name cannot exceed 100 characters.';
    }

    if (!form.summary.trim()) {
      nextErrors.summary = 'Please describe the symptoms or incident details.';
    } else if (form.summary.trim().length > 10000) {
      nextErrors.summary = 'Incident summary cannot exceed 10,000 characters.';
    }

    if (form.deployment_ref.trim().length > 200) {
      nextErrors.deployment_ref = 'Deployment reference cannot exceed 200 characters.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (submitting || !canCreate || !activeOrganizationId) {
      return;
    }

    setSubmitError('');

    if (!validateForm()) {
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        title: form.title.trim(),
        service_name: form.service_name.trim(),
        environment: form.environment,
        severity: form.severity,
        status: 'open',
        summary: form.summary.trim(),
        deployment_ref: form.deployment_ref.trim() || null,
      };

      const incident = await createIncident(payload, {
        orgId: activeOrganizationId,
      });

      if (!incident?.id) {
        throw new Error('The server did not return the created incident.');
      }

      navigate(`/cases/${incident.id}`, {
        replace: true,
        state: { notification: 'Incident created successfully.' },
      });
    } catch (error) {
      console.error('Incident creation failed:', error);

      if (error?.code === 'ORG_FORBIDDEN' || error?.status === 403) {
        setSubmitError(
          'You do not have permission to create incidents in this workspace.'
        );
      } else if (error?.status === 401) {
        setSubmitError('Your session may have expired. Please sign in again.');
      } else {
        setSubmitError(
          error?.message || 'Unable to create the incident. Please try again.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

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
        <CardContent className="py-10 text-center">
          <AlertCircle className="mx-auto mb-3 h-8 w-8 text-amber-400" />
          <h2 className="text-lg font-semibold text-white">
            No active workspace
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Select or create a workspace before creating an incident.
          </p>
          <Link to="/dashboard" className="mt-5 inline-block">
            <Button variant="secondary">Return to Dashboard</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  if (!canCreate) {
    return (
      <Card glass>
        <CardContent className="py-10 text-center">
          <ShieldCheck className="mx-auto mb-3 h-8 w-8 text-amber-400" />
          <h2 className="text-lg font-semibold text-white">
            Incident creation restricted
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Your workspace role does not allow incident creation.
            Contact a workspace administrator if you need access.
          </p>
          <Link to="/dashboard" className="mt-5 inline-block">
            <Button variant="secondary">Return to Dashboard</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              Create Incident
            </h1>
            <Badge tone="violet">New Incident</Badge>
          </div>

          <p className="mt-1 text-sm text-slate-400">
            Capture the incident details to begin a structured investigation.
          </p>

          <p className="mt-2 text-xs text-slate-500">
            Workspace: <span className="text-slate-300">{activeOrganization.name}</span>
          </p>
        </div>

        <Link to="/dashboard">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Dashboard
          </Button>
        </Link>
      </div>

      <Card glass>
        <CardHeader>
          <CardTitle>Incident details</CardTitle>
          <CardDescription>
            Provide accurate information. Investigation findings will be
            recorded separately from the initial incident report.
          </CardDescription>
        </CardHeader>

        <CardContent>
          {submitError && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div>
              <Input
                id="incident-title"
                name="title"
                label="Incident title"
                placeholder="e.g. Payment API latency increased after deployment"
                value={form.title}
                onChange={updateField}
                disabled={submitting}
              />
              {errors.title && (
                <p className="mt-1.5 text-xs text-red-400">{errors.title}</p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Input
                  id="incident-service"
                  name="service_name"
                  label="Affected service"
                  placeholder="e.g. payment-api"
                  value={form.service_name}
                  onChange={updateField}
                  disabled={submitting}
                />
                {errors.service_name && (
                  <p className="mt-1.5 text-xs text-red-400">
                    {errors.service_name}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="incident-environment"
                  className="block text-sm font-medium text-slate-200"
                >
                  Environment
                </label>

                <select
                  id="incident-environment"
                  name="environment"
                  value={form.environment}
                  onChange={updateField}
                  disabled={submitting}
                  className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0D16] px-3.5 text-sm text-white focus:border-[#7C5CFF] focus:outline-none focus:ring-2 focus:ring-[#7C5CFF]/25 disabled:opacity-50"
                >
                  <option value="production">Production</option>
                  <option value="staging">Staging</option>
                  <option value="development">Development</option>
                  <option value="qa">QA</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="incident-severity"
                className="block text-sm font-medium text-slate-200"
              >
                Severity
              </label>

              <select
                id="incident-severity"
                name="severity"
                value={form.severity}
                onChange={updateField}
                disabled={submitting}
                className="h-11 w-full rounded-xl border border-white/10 bg-[#0A0D16] px-3.5 text-sm text-white focus:border-[#7C5CFF] focus:outline-none focus:ring-2 focus:ring-[#7C5CFF]/25 disabled:opacity-50"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="incident-summary"
                className="mb-1.5 block text-sm font-medium text-slate-200"
              >
                Symptoms and incident details
              </label>

              <textarea
                id="incident-summary"
                name="summary"
                rows={6}
                value={form.summary}
                onChange={updateField}
                disabled={submitting}
                maxLength={10000}
                placeholder="Describe what happened, when it started, affected users, observed errors, logs, and any known recent changes..."
                className="w-full rounded-xl border border-white/10 bg-[#0A0D16] p-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#7C5CFF] focus:outline-none focus:ring-2 focus:ring-[#7C5CFF]/25 disabled:opacity-50"
              />

              <div className="mt-1 flex items-center justify-between">
                {errors.summary ? (
                  <p className="text-xs text-red-400">{errors.summary}</p>
                ) : (
                  <p className="text-xs text-slate-500">
                    Avoid guessing the root cause. Record observed facts.
                  </p>
                )}

                <span className="text-xs text-slate-500">
                  {form.summary.length}/10000
                </span>
              </div>
            </div>

            <div>
              <Input
                id="incident-deployment"
                name="deployment_ref"
                label="Deployment reference (optional)"
                placeholder="e.g. release-v2.14.0 or commit SHA"
                value={form.deployment_ref}
                onChange={updateField}
                disabled={submitting}
              />
              {errors.deployment_ref && (
                <p className="mt-1.5 text-xs text-red-400">
                  {errors.deployment_ref}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.025] p-3.5">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#8B75FF]" />
                <p className="text-xs leading-relaxed text-slate-400">
                  This incident will be created inside the currently selected
                  workspace. Access and permissions are enforced by the
                  backend, independently of this form.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <Link to="/dashboard">
                <Button variant="ghost" disabled={submitting}>
                  Cancel
                </Button>
              </Link>

              <Button type="submit" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating incident...
                  </>
                ) : (
                  <>
                    <FolderPlus className="h-4 w-4" />
                    Create Incident
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
