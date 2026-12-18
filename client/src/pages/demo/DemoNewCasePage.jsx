
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, AlertCircle } from 'lucide-react';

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

const initialForm = {
  title: '',
  service_name: '',
  environment: 'production',
  severity: 'medium',
  summary: '',
  deployment_ref: '',
};

export default function DemoNewCasePage() {
  const navigate = useNavigate();
  const { token, isActive } = useDemo();

  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (!isActive || !token) {
      setError('Your demo session is unavailable. Please start a new demo session.');
      return;
    }

    if (form.title.trim().length < 4) {
      setError('Incident title must contain at least 4 characters.');
      return;
    }

    if (!form.service_name.trim()) {
      setError('Please enter the affected service name.');
      return;
    }

    if (!form.summary.trim()) {
      setError('Please provide an incident summary.');
      return;
    }

    setLoading(true);

    try {
      const response = await demoApiClient.post(
        '/incidents',
        {
          title: form.title.trim(),
          service_name: form.service_name.trim(),
          environment: form.environment,
          severity: form.severity,
          status: 'open',
          summary: form.summary.trim(),
          deployment_ref: form.deployment_ref.trim() || null,
        },
        token
      );

      const incident = response?.data?.incident ?? response?.data;

      if (!incident?.id) {
        throw new Error('Incident was created, but its ID was not returned.');
      }

      navigate(`/demo/cases/${incident.id}`);
    } catch (err) {
      setError(err.message || 'Unable to create the incident. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (!isActive) {
    return (
      <Card className="glass">
        <CardContent className="p-6">
          <h2 className="text-lg font-semibold">Demo session unavailable</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Start a demo session before creating an incident.
          </p>
          <Button className="mt-4" onClick={() => navigate('/demo/start')}>
            Start demo
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          to="/demo/cases"
          className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft size={16} />
          Back to incidents
        </Link>

        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight">Create Incident</h1>
          <Badge>Demo workspace</Badge>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          Report an engineering incident and begin an isolated AI investigation.
        </p>
      </div>

      <Card className="glass">
        <CardHeader>
          <CardTitle>Incident information</CardTitle>
          <CardDescription>
            Provide the initial details about the issue affecting your service.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <label className="text-sm font-medium">Incident title *</label>
              <Input
                value={form.title}
                onChange={(event) => updateField('title', event.target.value)}
                placeholder="e.g. Checkout API latency increased"
                maxLength={200}
                required
              />
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium">Affected service *</label>
                <Input
                  value={form.service_name}
                  onChange={(event) => updateField('service_name', event.target.value)}
                  placeholder="e.g. checkout-api"
                  maxLength={100}
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Deployment reference</label>
                <Input
                  value={form.deployment_ref}
                  onChange={(event) => updateField('deployment_ref', event.target.value)}
                  placeholder="e.g. deploy-v2.4.1"
                  maxLength={200}
                />
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium">Environment *</label>
                <select
                  value={form.environment}
                  onChange={(event) => updateField('environment', event.target.value)}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="production">Production</option>
                  <option value="staging">Staging</option>
                  <option value="development">Development</option>
                  <option value="qa">QA</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Severity *</label>
                <select
                  value={form.severity}
                  onChange={(event) => updateField('severity', event.target.value)}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Incident summary *</label>
              <textarea
                value={form.summary}
                onChange={(event) => updateField('summary', event.target.value)}
                placeholder="Describe what happened, the symptoms observed, and the impact on users or systems..."
                rows={6}
                maxLength={10000}
                required
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
              <p className="text-xs text-muted-foreground">
                Include relevant symptoms and the impact of the incident.
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-500">
                <AlertCircle size={18} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-3 border-t border-border pt-5">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('/demo/cases')}
                disabled={loading}
              >
                Cancel
              </Button>

              <Button type="submit" disabled={loading}>
                <Plus size={16} className="mr-2" />
                {loading ? 'Creating incident...' : 'Create incident'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
