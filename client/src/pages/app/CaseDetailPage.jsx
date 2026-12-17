
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  BrainCircuit,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Code2,
  Edit3,
  FileText,
  FlaskConical,
  GitBranch,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Server,
  ShieldAlert,
  TerminalSquare,
  X,
  Lightbulb,
  CircleDot,
  History,
  ClipboardList,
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

import { useOrg } from '../../context/OrgContext';
import {
  getIncident,
  updateIncident,
  listIncidentObservations,
  createIncidentObservation,
  listIncidentHypotheses,
  createIncidentHypothesis,
  updateIncidentHypothesis,
  listIncidentHistory,
  runInvestigationAnalysis,
  getIncidentResolution,
  createIncidentResolution,
  verifyIncidentResolution,
  retainVerifiedResolution,
} from '../../services/incidentService';

const INCIDENT_STATUSES = [
  'open',
  'investigating',
  'mitigated',
  'resolved',
  'closed',
];

const ENVIRONMENTS = ['production', 'staging', 'development', 'qa'];
const SEVERITIES = ['critical', 'high', 'medium', 'low'];

const OBSERVATION_PAGE_SIZE = 20;
const HYPOTHESIS_PAGE_SIZE = 20;
const HISTORY_PAGE_SIZE = 20;

const HYPOTHESIS_STATUSES = [
  'proposed',
  'testing',
  'confirmed',
  'disproven',
  'abandoned',
];

const OBSERVATION_TYPES = [
  {
    value: 'log_snippet',
    label: 'Log snippet',
    description: 'Application or system logs',
    icon: FileText,
  },
  {
    value: 'stack_trace',
    label: 'Stack trace',
    description: 'Error traces and exceptions',
    icon: Code2,
  },
  {
    value: 'metric_anomaly',
    label: 'Metric anomaly',
    description: 'Unexpected metrics or patterns',
    icon: Activity,
  },
  {
    value: 'deploy_diff',
    label: 'Deployment diff',
    description: 'Deployment or configuration changes',
    icon: GitBranch,
  },
  {
    value: 'user_note',
    label: 'Investigation note',
    description: 'Manual observations and findings',
    icon: MessageSquare,
  },
];

const EMPTY_EDIT_FORM = {
  title: '',
  service_name: '',
  environment: 'production',
  severity: 'medium',
  summary: '',
  deployment_ref: '',
};

function formatDate(value) {
  if (!value) return 'Not available';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return 'Not available';

  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function getSeverityTone(severity) {
  switch (severity) {
    case 'critical': return 'danger';
    case 'high': return 'warning';
    case 'medium': return 'violet';
    case 'low': return 'success';
    default: return 'default';
  }
}

function getStatusTone(status) {
  switch (status) {
    case 'resolved':
    case 'closed':
    case 'confirmed':
      return 'success';
    case 'investigating':
    case 'testing':
      return 'violet';
    case 'mitigated':
    case 'proposed':
      return 'warning';
    case 'disproven':
    case 'abandoned':
      return 'danger';
    default:
      return 'default';
  }
}

function getErrorMessage(err) {
  if (err?.status === 401) {
    return 'Your session may have expired. Please sign in again.';
  }

  if (err?.status === 403) {
    return 'You do not have permission to perform this action.';
  }

  if (err?.status === 404) {
    return 'The requested resource could not be found in the selected workspace.';
  }

  if (err?.status === 409) {
    return err?.message ||
      'This resource cannot be updated in its current state. Refresh and try again.';
  }

  return err?.message || 'Something went wrong. Please try again.';
}

function createEditForm(incident) {
  return {
    title: incident.title || '',
    service_name: incident.service_name || '',
    environment: incident.environment || 'production',
    severity: incident.severity || 'medium',
    summary: incident.summary || '',
    deployment_ref: incident.deployment_ref || '',
  };
}

function validateEditForm(form) {
  if (form.title.trim().length < 4 || form.title.trim().length > 200) {
    return 'Title must contain between 4 and 200 characters.';
  }

  if (!form.service_name.trim() || form.service_name.trim().length > 100) {
    return 'Service name is required and must not exceed 100 characters.';
  }

  if (!ENVIRONMENTS.includes(form.environment)) {
    return 'Select a valid environment.';
  }

  if (!SEVERITIES.includes(form.severity)) {
    return 'Select a valid severity.';
  }

  if (!form.summary.trim() || form.summary.trim().length > 10000) {
    return 'Summary is required and must not exceed 10,000 characters.';
  }

  if (form.deployment_ref.trim().length > 200) {
    return 'Deployment reference cannot exceed 200 characters.';
  }

  return '';
}

function getObservationType(type) {
  return OBSERVATION_TYPES.find((item) => item.value === type) || {
    label: type || 'Observation',
    icon: FileText,
    description: '',
  };
}

function isTerminalHypothesis(status) {
  return status === 'disproven' || status === 'abandoned';
}

function getAvailableHypothesisStatuses(currentStatus) {
  if (isTerminalHypothesis(currentStatus)) {
    return [currentStatus];
  }

  if (currentStatus === 'confirmed') {
    return ['confirmed', 'disproven'];
  }

  return HYPOTHESIS_STATUSES;
}

// Investigation history helpers

function getHistoryEventDetails(eventType) {
  const events = {
    incident_created: {
      label: 'Incident created',
      description: 'A new incident was reported.',
      icon: Plus,
      tone: 'violet',
    },
    status_changed: {
      label: 'Incident status changed',
      description: 'The incident lifecycle status was updated.',
      icon: Activity,
      tone: 'warning',
    },
    observation_added: {
      label: 'Evidence added',
      description: 'A new investigation observation was recorded.',
      icon: FileText,
      tone: 'violet',
    },
    hypothesis_added: {
      label: 'Hypothesis created',
      description: 'A new root-cause hypothesis was proposed.',
      icon: Lightbulb,
      tone: 'violet',
    },
    hypothesis_updated: {
      label: 'Hypothesis updated',
      description: 'An investigation hypothesis was updated.',
      icon: RefreshCw,
      tone: 'warning',
    },
    resolution_recorded: {
      label: 'Resolution recorded',
      description: 'A resolution event was recorded.',
      icon: CheckCircle2,
      tone: 'success',
    },
    memory_retrieval: {
      label: 'Memory retrieval',
      description: 'An investigation memory event was recorded.',
      icon: BrainCircuit,
      tone: 'violet',
    },
  };

  return events[eventType] || {
    label: (eventType || 'unknown_event')
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' '),
    description: 'An investigation event was recorded.',
    icon: ClipboardList,
    tone: 'default',
  };
}

function getHistoryPayloadEntries(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return [];
  }

  return Object.entries(payload)
    .filter(([key, value]) => (
      !['org_id', 'incident_id', 'actor_id'].includes(key) &&
      value !== null &&
      value !== undefined &&
      typeof value !== 'object'
    ))
    .slice(0, 6);
}

function formatHistoryValue(value) {
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  return String(value);
}

function formatAssessmentLabel(value) {
  return String(value || 'item')
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .replace(/^\w/, (character) => character.toUpperCase());
}

function formatAssessmentValue(value) {
  if (value === null || value === undefined || value === '') {
    return 'Not available';
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  if (typeof value === 'object') {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return 'Structured data';
    }
  }

  return String(value);
}

function getAssessmentEntries(value) {
  if (Array.isArray(value)) {
    return value.map((item, index) => [
      `item_${index + 1}`,
      item,
    ]);
  }

  if (value && typeof value === 'object') {
    return Object.entries(value);
  }

  if (value === null || value === undefined) {
    return [];
  }

  return [['result', value]];
}

const fieldClass =
  'mt-2 w-full rounded-lg border border-white/10 bg-[#090B12] px-3 py-2.5 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-[#8B75FF] disabled:cursor-not-allowed disabled:opacity-50';

const labelClass = 'block text-sm font-medium text-slate-300';

export function CaseDetailPage() {
  const { caseId } = useParams();

  const {
    activeOrganizationId,
    activeOrganizationRole,
    loading: workspaceLoading,
  } = useOrg();

  const [incident, setIncident] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [statusDraft, setStatusDraft] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [statusSuccess, setStatusSuccess] = useState('');

  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState(EMPTY_EDIT_FORM);
  const [savingDetails, setSavingDetails] = useState(false);
  const [editError, setEditError] = useState('');
  const [editSuccess, setEditSuccess] = useState('');

  // Observations
  const [observations, setObservations] = useState([]);
  const [observationsPagination, setObservationsPagination] = useState({
    page: 1,
    limit: OBSERVATION_PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });
  const [observationsPage, setObservationsPage] = useState(1);
  const [observationsRefreshKey, setObservationsRefreshKey] = useState(0);
  const [observationsLoading, setObservationsLoading] = useState(false);
  const [observationsError, setObservationsError] = useState('');

  const [observationType, setObservationType] = useState('user_note');
  const [observationContent, setObservationContent] = useState('');
  const [savingObservation, setSavingObservation] = useState(false);
  const [observationError, setObservationError] = useState('');
  const [observationSuccess, setObservationSuccess] = useState('');

  // Hypotheses
  const [hypotheses, setHypotheses] = useState([]);
  const [hypothesesPagination, setHypothesesPagination] = useState({
    page: 1,
    limit: HYPOTHESIS_PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });
  const [hypothesesPage, setHypothesesPage] = useState(1);
  const [hypothesesRefreshKey, setHypothesesRefreshKey] = useState(0);
  const [hypothesesLoading, setHypothesesLoading] = useState(false);
  const [hypothesesError, setHypothesesError] = useState('');

  const [hypothesisStatement, setHypothesisStatement] = useState('');
  const [hypothesisEvidence, setHypothesisEvidence] = useState('');
  const [savingHypothesis, setSavingHypothesis] = useState(false);
  const [hypothesisCreateError, setHypothesisCreateError] = useState('');
  const [hypothesisCreateSuccess, setHypothesisCreateSuccess] = useState('');

  const [hypothesisDrafts, setHypothesisDrafts] = useState({});
  const [updatingHypothesisId, setUpdatingHypothesisId] = useState(null);
  const [hypothesisUpdateErrors, setHypothesisUpdateErrors] = useState({});
  const [hypothesisUpdateSuccess, setHypothesisUpdateSuccess] = useState({});

  // Investigation assessment
  const [investigationAnalysis, setInvestigationAnalysis] = useState(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState('');
  const analysisControllerRef = useRef(null);

  // Investigation history
  const [history, setHistory] = useState([]);
    // Verified resolution and Hindsight retention
  const [resolution, setResolution] = useState(null);
  const [resolutionLoading, setResolutionLoading] = useState(false);
  const [resolutionError, setResolutionError] = useState('');

  const [resolutionForm, setResolutionForm] = useState({
    root_cause: '',
    resolution_steps: '',
    preventive_actions: '',
    confirmed_hypothesis_id: '',
  });

  const [resolutionSaving, setResolutionSaving] = useState(false);
  const [resolutionActionError, setResolutionActionError] = useState('');
  const [resolutionActionSuccess, setResolutionActionSuccess] = useState('');

  const [resolutionVerifying, setResolutionVerifying] = useState(false);
  const [retentionLoading, setRetentionLoading] = useState(false);
  const [retentionResult, setRetentionResult] = useState(null);
  const [historyPagination, setHistoryPagination] = useState({
    page: 1,
    limit: HISTORY_PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });
  const [historyPage, setHistoryPage] = useState(1);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');

  const scopeRef = useRef({
    orgId: activeOrganizationId,
    caseId,
    mounted: true,
  });

  scopeRef.current = {
    orgId: activeOrganizationId,
    caseId,
    mounted: scopeRef.current.mounted,
  };

  const canUpdateIncident = [
    'owner',
    'admin',
    'engineer',
  ].includes(activeOrganizationRole);

  useEffect(() => {
    scopeRef.current.mounted = true;

    return () => {
      scopeRef.current.mounted = false;
      analysisControllerRef.current?.abort();
    };
  }, []);
  // Load incident
  useEffect(() => {
    if (workspaceLoading) return;

    if (!activeOrganizationId) {
      setIncident(null);
      setLoading(false);
      setError('No active workspace is selected.');
      return;
    }

    if (!caseId) {
      setIncident(null);
      setLoading(false);
      setError('No incident ID was provided.');
      return;
    }

    const controller = new AbortController();

    async function loadIncident() {
      setLoading(true);
      setError('');
      setIncident(null);
      setStatusDraft('');
      setStatusError('');
      setStatusSuccess('');
      setIsEditing(false);
      setEditError('');
      setEditSuccess('');

      setObservations([]);
      setObservationsPage(1);
      setObservationsError('');
      setObservationError('');
      setObservationSuccess('');

      setHypotheses([]);
      setHypothesesPage(1);
      setHypothesesError('');
      setHypothesisCreateError('');
      setHypothesisCreateSuccess('');
      setHypothesisUpdateErrors({});
      setHypothesisUpdateSuccess({});
      setHypothesisDrafts({});

      setHistory([]);
      setHistoryPage(1);
      setHistoryError('');

      // Cancel and clear analysis belonging to the previously selected incident.
      analysisControllerRef.current?.abort();
      analysisControllerRef.current = null;
      setInvestigationAnalysis(null);
      setAnalysisLoading(false);
      setAnalysisError('');

      try {
        const result = await getIncident(caseId, {
          orgId: activeOrganizationId,
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setIncident(result);
          setStatusDraft(result.status || 'open');
          setEditForm(createEditForm(result));
        }
      } catch (err) {
        if (controller.signal.aborted) return;

        console.error('Failed to load incident:', err);
        setError(getErrorMessage(err));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadIncident();

    return () => controller.abort();
  }, [caseId, activeOrganizationId, workspaceLoading]);

  // Load observations
  useEffect(() => {
    if (
      workspaceLoading ||
      loading ||
      !incident ||
      !activeOrganizationId ||
      incident.id !== caseId
    ) {
      return;
    }

    if (incident.org_id && incident.org_id !== activeOrganizationId) {
      return;
    }

    const controller = new AbortController();
    const requestedOrgId = activeOrganizationId;
    const requestedCaseId = caseId;

    async function loadObservations() {
      setObservationsLoading(true);
      setObservationsError('');

      try {
        const result = await listIncidentObservations(
          requestedCaseId,
          {
            page: observationsPage,
            limit: OBSERVATION_PAGE_SIZE,
          },
          {
            orgId: requestedOrgId,
            signal: controller.signal,
          }
        );

        if (controller.signal.aborted) return;

        if (
          scopeRef.current.orgId !== requestedOrgId ||
          scopeRef.current.caseId !== requestedCaseId
        ) {
          return;
        }

        if (!Array.isArray(result?.observations)) {
          throw new Error('The observations response was not in the expected format.');
        }

        setObservations(result.observations);
        setObservationsPagination(
          result.pagination || {
            page: observationsPage,
            limit: OBSERVATION_PAGE_SIZE,
            total: result.observations.length,
            totalPages: 1,
          }
        );
      } catch (err) {
        if (controller.signal.aborted) return;

        console.error('Failed to load observations:', err);
        setObservationsError(getErrorMessage(err));
      } finally {
        if (!controller.signal.aborted) {
          setObservationsLoading(false);
        }
      }
    }

    loadObservations();

    return () => controller.abort();
  }, [
    caseId,
    activeOrganizationId,
    workspaceLoading,
    loading,
    incident?.id,
    incident?.org_id,
    observationsPage,
    observationsRefreshKey,
  ]);

  // Load investigation hypotheses
  useEffect(() => {
    if (
      workspaceLoading ||
      loading ||
      !incident ||
      !activeOrganizationId ||
      incident.id !== caseId
    ) {
      return;
    }

    if (incident.org_id && incident.org_id !== activeOrganizationId) {
      return;
    }

    const controller = new AbortController();
    const requestedOrgId = activeOrganizationId;
    const requestedCaseId = caseId;

    async function loadHypotheses() {
      setHypothesesLoading(true);
      setHypothesesError('');

      try {
        const result = await listIncidentHypotheses(
          requestedCaseId,
          {
            page: hypothesesPage,
            limit: HYPOTHESIS_PAGE_SIZE,
          },
          {
            orgId: requestedOrgId,
            signal: controller.signal,
          }
        );

        if (controller.signal.aborted) return;

        if (
          scopeRef.current.orgId !== requestedOrgId ||
          scopeRef.current.caseId !== requestedCaseId
        ) {
          return;
        }

        if (!Array.isArray(result?.hypotheses)) {
          throw new Error('The hypotheses response was not in the expected format.');
        }

        setHypotheses(result.hypotheses);
        setHypothesesPagination(
          result.pagination || {
            page: hypothesesPage,
            limit: HYPOTHESIS_PAGE_SIZE,
            total: result.hypotheses.length,
            totalPages: 1,
          }
        );

        setHypothesisDrafts((previous) => {
          const next = { ...previous };

          for (const hypothesis of result.hypotheses) {
            next[hypothesis.id] = {
              status: hypothesis.status,
              failure_reason: hypothesis.failure_reason || '',
            };
          }

          return next;
        });
      } catch (err) {
        if (controller.signal.aborted) return;

        console.error('Failed to load hypotheses:', err);
        setHypothesesError(getErrorMessage(err));
      } finally {
        if (!controller.signal.aborted) {
          setHypothesesLoading(false);
        }
      }
    }

    loadHypotheses();

    return () => controller.abort();
  }, [
    caseId,
    activeOrganizationId,
    workspaceLoading,
    loading,
    incident?.id,
    incident?.org_id,
    hypothesesPage,
    hypothesesRefreshKey,
  ]);

  // Load investigation history
  useEffect(() => {
    if (
      workspaceLoading ||
      loading ||
      !incident ||
      !activeOrganizationId ||
      incident.id !== caseId
    ) {
      return;
    }

    if (incident.org_id && incident.org_id !== activeOrganizationId) {
      return;
    }

    const controller = new AbortController();
    const requestedOrgId = activeOrganizationId;
    const requestedCaseId = caseId;

    async function loadHistory() {
      setHistoryLoading(true);
      setHistoryError('');

      try {
        const result = await listIncidentHistory(
          requestedCaseId,
          {
            page: historyPage,
            limit: HISTORY_PAGE_SIZE,
          },
          {
            orgId: requestedOrgId,
            signal: controller.signal,
          }
        );

        if (controller.signal.aborted) return;

        if (
          scopeRef.current.orgId !== requestedOrgId ||
          scopeRef.current.caseId !== requestedCaseId
        ) {
          return;
        }

        if (!Array.isArray(result?.history)) {
          throw new Error('The investigation history response was not in the expected format.');
        }

        setHistory(result.history);
        setHistoryPagination(
          result.pagination || {
            page: historyPage,
            limit: HISTORY_PAGE_SIZE,
            total: result.history.length,
            totalPages: result.history.length > 0 ? 1 : 0,
          }
        );
      } catch (err) {
        if (controller.signal.aborted) return;

        console.error('Failed to load investigation history:', err);
        setHistoryError(getErrorMessage(err));
      } finally {
        if (!controller.signal.aborted) {
          setHistoryLoading(false);
        }
      }
    }

    loadHistory();

    return () => controller.abort();
  }, [
    caseId,
    activeOrganizationId,
    workspaceLoading,
    loading,
    incident?.id,
    incident?.org_id,
    historyPage,
    historyRefreshKey,
  ]);
    // Load the incident's resolution
  useEffect(() => {
    if (
      workspaceLoading ||
      loading ||
      !incident ||
      !activeOrganizationId ||
      incident.id !== caseId
    ) {
      return;
    }

    const controller = new AbortController();
    const requestedOrgId = activeOrganizationId;
    const requestedCaseId = caseId;

    async function loadResolution() {
      setResolutionLoading(true);
      setResolutionError('');
      setResolution(null);
      setRetentionResult(null);

      try {
        const result = await getIncidentResolution(requestedCaseId, {
          orgId: requestedOrgId,
          signal: controller.signal,
        });

        if (
          controller.signal.aborted ||
          !scopeRef.current.mounted ||
          scopeRef.current.orgId !== requestedOrgId ||
          scopeRef.current.caseId !== requestedCaseId
        ) {
          return;
        }

        setResolution(result || null);

        if (result) {
          setResolutionForm({
            root_cause: result.root_cause || '',
            resolution_steps: result.resolution_steps || '',
            preventive_actions: result.preventive_actions || '',
            confirmed_hypothesis_id:
              result.confirmed_hypothesis_id || '',
          });
        } else {
          setResolutionForm({
            root_cause: '',
            resolution_steps: '',
            preventive_actions: '',
            confirmed_hypothesis_id: '',
          });
        }
      } catch (err) {
        if (controller.signal.aborted) return;

        if (
          scopeRef.current.orgId !== requestedOrgId ||
          scopeRef.current.caseId !== requestedCaseId
        ) {
          return;
        }

        console.error('Failed to load incident resolution:', err);
        setResolutionError(getErrorMessage(err));
      } finally {
        if (
          !controller.signal.aborted &&
          scopeRef.current.orgId === requestedOrgId &&
          scopeRef.current.caseId === requestedCaseId &&
          scopeRef.current.mounted
        ) {
          setResolutionLoading(false);
        }
      }
    }

    loadResolution();

    return () => controller.abort();
  }, [
    caseId,
    activeOrganizationId,
    workspaceLoading,
    loading,
    incident?.id,
    incident?.org_id,
  ]);
  async function handleRunInvestigationAnalysis() {
    if (
      !incident ||
      !activeOrganizationId ||
      analysisLoading ||
      !scopeRef.current.mounted
    ) {
      return;
    }

    const requestedOrgId = activeOrganizationId;
    const requestedCaseId = caseId;

    // Cancel any previous analysis request before starting another.
    analysisControllerRef.current?.abort();

    const controller = new AbortController();
    analysisControllerRef.current = controller;

    setAnalysisLoading(true);
    setAnalysisError('');

    try {
      const result = await runInvestigationAnalysis(requestedCaseId, {
        orgId: requestedOrgId,
        signal: controller.signal,
      });

      if (
        controller.signal.aborted ||
        !scopeRef.current.mounted ||
        scopeRef.current.orgId !== requestedOrgId ||
        scopeRef.current.caseId !== requestedCaseId
      ) {
        return;
      }

      // The API response body is { ok: true, data: assessment }.
      const assessmentResult = result?.data ?? result;

      if (
        !assessmentResult?.assessment ||
        assessmentResult.assessment.evidence_coverage === undefined
      ) {
        throw new Error(
          'The investigation assessment response was not in the expected format.'
        );
      }

      setInvestigationAnalysis(assessmentResult);
    } catch (err) {
      if (controller.signal.aborted) return;

      console.error('Failed to run investigation analysis:', err);
      setAnalysisError(getErrorMessage(err));
    } finally {
      if (
        !controller.signal.aborted &&
        scopeRef.current.mounted &&
        scopeRef.current.orgId === requestedOrgId &&
        scopeRef.current.caseId === requestedCaseId
      ) {
        setAnalysisLoading(false);
      }

      if (analysisControllerRef.current === controller) {
        analysisControllerRef.current = null;
      }
    }
  }

  function retryHistory() {
    setHistoryError('');
    setHistoryRefreshKey((previous) => previous + 1);
  }

  async function handleStatusUpdate() {
    if (!incident || !activeOrganizationId || !canUpdateIncident) return;
    if (savingStatus || savingDetails) return;

    if (!INCIDENT_STATUSES.includes(statusDraft)) {
      setStatusError('Please select a valid incident status.');
      return;
    }

    if (statusDraft === incident.status) return;

    const requestedOrgId = activeOrganizationId;
    const requestedCaseId = caseId;

    setSavingStatus(true);
    setStatusError('');
    setStatusSuccess('');

    try {
      const updatedIncident = await updateIncident(
        incident.id,
        { status: statusDraft },
        { orgId: requestedOrgId }
      );

      if (
        scopeRef.current.orgId !== requestedOrgId ||
        scopeRef.current.caseId !== requestedCaseId ||
        !scopeRef.current.mounted
      ) {
        return;
      }

      setIncident(updatedIncident);
      setStatusDraft(updatedIncident.status);
      setEditForm(createEditForm(updatedIncident));
      setStatusSuccess('Incident status updated successfully.');

      setHistoryPage(1);
      setHistoryRefreshKey((previous) => previous + 1);
    } catch (err) {
      if (
        scopeRef.current.orgId !== requestedOrgId ||
        scopeRef.current.caseId !== requestedCaseId
      ) {
        return;
      }

      console.error('Failed to update incident status:', err);
      setStatusError(getErrorMessage(err));
      setStatusDraft(incident.status);
    } finally {
      if (
        scopeRef.current.orgId === requestedOrgId &&
        scopeRef.current.caseId === requestedCaseId &&
        scopeRef.current.mounted
      ) {
        setSavingStatus(false);
      }
    }
  }

  function handleEditStart() {
    setEditForm(createEditForm(incident));
    setEditError('');
    setEditSuccess('');
    setIsEditing(true);
  }

  function handleEditCancel() {
    setEditForm(createEditForm(incident));
    setEditError('');
    setEditSuccess('');
    setIsEditing(false);
  }

  function handleEditChange(event) {
    const { name, value } = event.target;

    setEditForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    setEditError('');
    setEditSuccess('');
  }

  async function handleDetailsUpdate(event) {
    event.preventDefault();

    if (!incident || !activeOrganizationId || !canUpdateIncident) return;
    if (savingDetails || savingStatus) return;

    const validationError = validateEditForm(editForm);

    if (validationError) {
      setEditError(validationError);
      return;
    }

    const requestedOrgId = activeOrganizationId;
    const requestedCaseId = caseId;

    setSavingDetails(true);
    setEditError('');
    setEditSuccess('');

    const payload = {
      title: editForm.title.trim(),
      service_name: editForm.service_name.trim(),
      environment: editForm.environment,
      severity: editForm.severity,
      summary: editForm.summary.trim(),
      deployment_ref: editForm.deployment_ref.trim() || null,
    };

    try {
      const updatedIncident = await updateIncident(
        incident.id,
        payload,
        { orgId: requestedOrgId }
      );

      if (
        scopeRef.current.orgId !== requestedOrgId ||
        scopeRef.current.caseId !== requestedCaseId ||
        !scopeRef.current.mounted
      ) {
        return;
      }

      setIncident(updatedIncident);
      setEditForm(createEditForm(updatedIncident));
      setIsEditing(false);
      setEditSuccess('Incident details saved successfully.');
    } catch (err) {
      if (
        scopeRef.current.orgId !== requestedOrgId ||
        scopeRef.current.caseId !== requestedCaseId
      ) {
        return;
      }

      console.error('Failed to update incident details:', err);
      setEditError(getErrorMessage(err));
    } finally {
      if (
        scopeRef.current.orgId === requestedOrgId &&
        scopeRef.current.caseId === requestedCaseId &&
        scopeRef.current.mounted
      ) {
        setSavingDetails(false);
      }
    }
  }

  async function handleCreateObservation(event) {
    event.preventDefault();

    if (!incident || !activeOrganizationId || !canUpdateIncident) return;
    if (savingObservation) return;

    const content = observationContent.trim();

    if (!OBSERVATION_TYPES.some((item) => item.value === observationType)) {
      setObservationError('Select a valid observation type.');
      return;
    }

    if (!content) {
      setObservationError('Observation content cannot be empty.');
      return;
    }

    if (content.length > 10000) {
      setObservationError('Observation content cannot exceed 10,000 characters.');
      return;
    }

    const requestedOrgId = activeOrganizationId;
    const requestedCaseId = caseId;

    setSavingObservation(true);
    setObservationError('');
    setObservationSuccess('');

    try {
      await createIncidentObservation(
        incident.id,
        {
          observation_type: observationType,
          content,
        },
        { orgId: requestedOrgId }
      );

      if (
        scopeRef.current.orgId !== requestedOrgId ||
        scopeRef.current.caseId !== requestedCaseId ||
        !scopeRef.current.mounted
      ) {
        return;
      }

      setObservationContent('');
      setObservationSuccess('Observation added successfully.');

      const nextTotal = (observationsPagination.total || 0) + 1;
      const lastPage = Math.max(
        1,
        Math.ceil(nextTotal / OBSERVATION_PAGE_SIZE)
      );

      setObservationsPage(lastPage);
      setObservationsRefreshKey((previous) => previous + 1);

      setHistoryPage(1);
      setHistoryRefreshKey((previous) => previous + 1);
    } catch (err) {
      if (
        scopeRef.current.orgId !== requestedOrgId ||
        scopeRef.current.caseId !== requestedCaseId
      ) {
        return;
      }

      console.error('Failed to create observation:', err);
      setObservationError(getErrorMessage(err));
    } finally {
      if (
        scopeRef.current.orgId === requestedOrgId &&
        scopeRef.current.caseId === requestedCaseId &&
        scopeRef.current.mounted
      ) {
        setSavingObservation(false);
      }
    }
  }

  function retryObservations() {
    setObservationsError('');
    setObservationsRefreshKey((previous) => previous + 1);
  }

  // Create hypothesis
  async function handleCreateHypothesis(event) {
    event.preventDefault();

    if (!incident || !activeOrganizationId || !canUpdateIncident) return;
    if (savingHypothesis) return;

    const statement = hypothesisStatement.trim();
    const evidence = hypothesisEvidence.trim();

    if (statement.length < 4 || statement.length > 5000) {
      setHypothesisCreateError(
        'Hypothesis statement must contain between 4 and 5,000 characters.'
      );
      return;
    }

    if (evidence.length > 10000) {
      setHypothesisCreateError(
        'Evidence summary cannot exceed 10,000 characters.'
      );
      return;
    }

    const requestedOrgId = activeOrganizationId;
    const requestedCaseId = caseId;

    setSavingHypothesis(true);
    setHypothesisCreateError('');
    setHypothesisCreateSuccess('');

    try {
      await createIncidentHypothesis(
        incident.id,
        {
          statement,
          evidence_summary: evidence || null,
        },
        { orgId: requestedOrgId }
      );

      if (
        scopeRef.current.orgId !== requestedOrgId ||
        scopeRef.current.caseId !== requestedCaseId ||
        !scopeRef.current.mounted
      ) {
        return;
      }

      setHypothesisStatement('');
      setHypothesisEvidence('');
      setHypothesisCreateSuccess('Investigation hypothesis created.');

      const nextTotal = (hypothesesPagination.total || 0) + 1;
      const lastPage = Math.max(
        1,
        Math.ceil(nextTotal / HYPOTHESIS_PAGE_SIZE)
      );

      setHypothesesPage(lastPage);
      setHypothesesRefreshKey((previous) => previous + 1);

      setHistoryPage(1);
      setHistoryRefreshKey((previous) => previous + 1);
    } catch (err) {
      if (
        scopeRef.current.orgId !== requestedOrgId ||
        scopeRef.current.caseId !== requestedCaseId
      ) {
        return;
      }

      console.error('Failed to create hypothesis:', err);
      setHypothesisCreateError(getErrorMessage(err));
    } finally {
      if (
        scopeRef.current.orgId === requestedOrgId &&
        scopeRef.current.caseId === requestedCaseId &&
        scopeRef.current.mounted
      ) {
        setSavingHypothesis(false);
      }
    }
  }

  function handleHypothesisDraftChange(hypothesisId, field, value) {
    setHypothesisDrafts((previous) => ({
      ...previous,
      [hypothesisId]: {
        ...previous[hypothesisId],
        [field]: value,
      },
    }));

    setHypothesisUpdateErrors((previous) => ({
      ...previous,
      [hypothesisId]: '',
    }));

    setHypothesisUpdateSuccess((previous) => ({
      ...previous,
      [hypothesisId]: '',
    }));
  }

  async function handleHypothesisUpdate(hypothesis) {
    if (!incident || !activeOrganizationId || !canUpdateIncident) return;
    if (updatingHypothesisId) return;

    const draft = hypothesisDrafts[hypothesis.id];

    if (!draft) return;

    const currentStatus = hypothesis.status;
    const nextStatus = draft.status;
    const failureReason = (draft.failure_reason || '').trim();

    if (!HYPOTHESIS_STATUSES.includes(nextStatus)) {
      setHypothesisUpdateErrors((previous) => ({
        ...previous,
        [hypothesis.id]: 'Select a valid hypothesis status.',
      }));
      return;
    }

    if (isTerminalHypothesis(currentStatus) && nextStatus !== currentStatus) {
      setHypothesisUpdateErrors((previous) => ({
        ...previous,
        [hypothesis.id]: 'A disproven or abandoned hypothesis is terminal and cannot change status.',
      }));
      return;
    }

    if (
      currentStatus === 'confirmed' &&
      !['confirmed', 'disproven'].includes(nextStatus)
    ) {
      setHypothesisUpdateErrors((previous) => ({
        ...previous,
        [hypothesis.id]: 'A confirmed hypothesis can only remain confirmed or become disproven.',
      }));
      return;
    }

    if (
      ['disproven', 'abandoned'].includes(nextStatus) &&
      !failureReason
    ) {
      setHypothesisUpdateErrors((previous) => ({
        ...previous,
        [hypothesis.id]: 'A failure reason is required for disproven or abandoned hypotheses.',
      }));
      return;
    }

    const requestedOrgId = activeOrganizationId;
    const requestedCaseId = caseId;

    setUpdatingHypothesisId(hypothesis.id);

    setHypothesisUpdateErrors((previous) => ({
      ...previous,
      [hypothesis.id]: '',
    }));

    setHypothesisUpdateSuccess((previous) => ({
      ...previous,
      [hypothesis.id]: '',
    }));

    try {
      const payload = {};

      if (nextStatus !== currentStatus) {
        payload.status = nextStatus;
      }

      if (
        ['disproven', 'abandoned'].includes(nextStatus) &&
        failureReason !== (hypothesis.failure_reason || '')
      ) {
        payload.failure_reason = failureReason;
      }

      if (Object.keys(payload).length === 0) {
        setHypothesisUpdateErrors((previous) => ({
          ...previous,
          [hypothesis.id]: 'There are no changes to save.',
        }));
        return;
      }

      await updateIncidentHypothesis(
        incident.id,
        hypothesis.id,
        payload,
        { orgId: requestedOrgId }
      );

      if (
        scopeRef.current.orgId !== requestedOrgId ||
        scopeRef.current.caseId !== requestedCaseId ||
        !scopeRef.current.mounted
      ) {
        return;
      }

      setHypothesisUpdateSuccess((previous) => ({
        ...previous,
        [hypothesis.id]: 'Hypothesis updated successfully.',
      }));

      setHypothesesRefreshKey((previous) => previous + 1);

      setHistoryPage(1);
      setHistoryRefreshKey((previous) => previous + 1);
    } catch (err) {
      if (
        scopeRef.current.orgId !== requestedOrgId ||
        scopeRef.current.caseId !== requestedCaseId
      ) {
        return;
      }

      console.error('Failed to update hypothesis:', err);

      setHypothesisUpdateErrors((previous) => ({
        ...previous,
        [hypothesis.id]: getErrorMessage(err),
      }));
    } finally {
      if (
        scopeRef.current.orgId === requestedOrgId &&
        scopeRef.current.caseId === requestedCaseId &&
        scopeRef.current.mounted
      ) {
        setUpdatingHypothesisId(null);
      }
    }
  }

  function retryHypotheses() {
    setHypothesesError('');
    setHypothesesRefreshKey((previous) => previous + 1);
  }
    // Create a draft resolution from a confirmed hypothesis
  async function handleCreateResolution(event) {
    event.preventDefault();

    if (!incident || !activeOrganizationId || !canUpdateIncident) return;
    if (resolutionSaving || resolution) return;

    const rootCause = resolutionForm.root_cause.trim();
    const resolutionSteps = resolutionForm.resolution_steps.trim();
    const preventiveActions = resolutionForm.preventive_actions.trim();
    const confirmedHypothesis = hypotheses.find(
      (item) =>
        item.id === resolutionForm.confirmed_hypothesis_id &&
        item.status === 'confirmed'
    );

    if (!rootCause || !resolutionSteps || !confirmedHypothesis) {
      setResolutionActionError(
        'Root cause, resolution steps, and a confirmed hypothesis are required.'
      );
      return;
    }

    const requestedOrgId = activeOrganizationId;
    const requestedCaseId = caseId;

    setResolutionSaving(true);
    setResolutionActionError('');
    setResolutionActionSuccess('');

    try {
      const result = await createIncidentResolution(
        incident.id,
        {
          root_cause: rootCause,
          resolution_steps: resolutionSteps,
          preventive_actions: preventiveActions || null,
          confirmed_hypothesis_id: confirmedHypothesis.id,
        },
        { orgId: requestedOrgId }
      );

      if (
        scopeRef.current.orgId !== requestedOrgId ||
        scopeRef.current.caseId !== requestedCaseId ||
        !scopeRef.current.mounted
      ) {
        return;
      }

      setResolution(result);
      setResolutionActionSuccess('Draft resolution created successfully.');

      setHistoryPage(1);
      setHistoryRefreshKey((previous) => previous + 1);
    } catch (err) {
      if (
        scopeRef.current.orgId !== requestedOrgId ||
        scopeRef.current.caseId !== requestedCaseId
      ) {
        return;
      }

      console.error('Failed to create resolution:', err);
      setResolutionActionError(getErrorMessage(err));
    } finally {
      if (
        scopeRef.current.orgId === requestedOrgId &&
        scopeRef.current.caseId === requestedCaseId &&
        scopeRef.current.mounted
      ) {
        setResolutionSaving(false);
      }
    }
  }

  // Verify a draft resolution (owner/admin only)
  async function handleVerifyResolution() {
    const canVerify = ['owner', 'admin'].includes(activeOrganizationRole);

    if (!incident || !activeOrganizationId || !resolution || !canVerify) {
      return;
    }

    if (resolutionVerifying) return;

    const requestedOrgId = activeOrganizationId;
    const requestedCaseId = caseId;

    setResolutionVerifying(true);
    setResolutionActionError('');
    setResolutionActionSuccess('');

    try {
      const result = await verifyIncidentResolution(
        incident.id,
        resolution.id,
        { orgId: requestedOrgId }
      );

      if (
        scopeRef.current.orgId !== requestedOrgId ||
        scopeRef.current.caseId !== requestedCaseId ||
        !scopeRef.current.mounted
      ) {
        return;
      }

      setResolution(result);
      setIncident((previous) =>
        previous ? { ...previous, status: 'resolved' } : previous
      );
      setStatusDraft('resolved');
      setResolutionActionSuccess(
        'Resolution verified. It is now eligible for Hindsight retention.'
      );

      setHistoryPage(1);
      setHistoryRefreshKey((previous) => previous + 1);
    } catch (err) {
      if (
        scopeRef.current.orgId !== requestedOrgId ||
        scopeRef.current.caseId !== requestedCaseId
      ) {
        return;
      }

      console.error('Failed to verify resolution:', err);
      setResolutionActionError(getErrorMessage(err));
    } finally {
      if (
        scopeRef.current.orgId === requestedOrgId &&
        scopeRef.current.caseId === requestedCaseId &&
        scopeRef.current.mounted
      ) {
        setResolutionVerifying(false);
      }
    }
  }

  // Retain only a verified resolution in Hindsight (owner/admin only)
  async function handleRetainResolution() {
    const canRetain = ['owner', 'admin'].includes(activeOrganizationRole);

    if (
      !incident ||
      !activeOrganizationId ||
      !resolution ||
      resolution.verification_status !== 'verified' ||
      !canRetain
    ) {
      return;
    }

    if (retentionLoading) return;

    const requestedOrgId = activeOrganizationId;
    const requestedCaseId = caseId;

    setRetentionLoading(true);
    setResolutionActionError('');
    setResolutionActionSuccess('');

    try {
      const result = await retainVerifiedResolution(resolution.id, {
        orgId: requestedOrgId,
      });

      if (
        scopeRef.current.orgId !== requestedOrgId ||
        scopeRef.current.caseId !== requestedCaseId ||
        !scopeRef.current.mounted
      ) {
        return;
      }

      setRetentionResult(result);
      setResolutionActionSuccess(
        result?.alreadyRetained
          ? 'This verified resolution is already retained in Hindsight.'
          : result?.event?.status === 'succeeded'
            ? 'Verified resolution successfully retained in Hindsight.'
            : 'Hindsight retention has been submitted.'
      );

      setHistoryPage(1);
      setHistoryRefreshKey((previous) => previous + 1);
    } catch (err) {
      if (
        scopeRef.current.orgId !== requestedOrgId ||
        scopeRef.current.caseId !== requestedCaseId
      ) {
        return;
      }

      console.error('Failed to retain resolution:', err);
      setResolutionActionError(getErrorMessage(err));
    } finally {
      if (
        scopeRef.current.orgId === requestedOrgId &&
        scopeRef.current.caseId === requestedCaseId &&
        scopeRef.current.mounted
      ) {
        setRetentionLoading(false);
      }
    }
  }

  if (workspaceLoading || loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#8B75FF]" />
        <span className="ml-3 text-sm text-slate-400">
          Loading incident...
        </span>
      </div>
    );
  }

  if (error || !incident) {
    return (
      <div className="mx-auto max-w-2xl">
        <Card glass>
          <CardContent className="py-10 text-center">
            <ShieldAlert className="mx-auto mb-3 h-9 w-9 text-amber-400" />

            <h2 className="text-lg font-semibold text-white">
              Unable to load incident
            </h2>

            <p className="mt-2 text-sm text-slate-400">
              {error || 'The requested incident is unavailable.'}
            </p>

            <div className="mt-6 flex justify-center gap-3">
              <Button
                variant="secondary"
                onClick={() => window.location.reload()}
              >
                <RefreshCw className="h-4 w-4" />
                Retry
              </Button>

              <Link to="/dashboard">
                <Button variant="ghost">
                  Back to Dashboard
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-sm text-[#B6A7FF]">
              {incident.incident_key || `INCIDENT / ${incident.id}`}
            </span>

            <Badge tone={getStatusTone(incident.status)}>
              {incident.status}
            </Badge>

            <Badge tone={getSeverityTone(incident.severity)}>
              {incident.severity} severity
            </Badge>
          </div>

          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">
            {incident.title}
          </h1>

          <p className="mt-1 text-sm text-slate-400">
            Incident investigation workspace
          </p>
        </div>

        <Link to="/dashboard">
          <Button variant="secondary" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Button>
        </Link>
      </div>

      {editSuccess && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-400"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {editSuccess}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Incident overview */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <TerminalSquare className="h-4 w-4 text-[#8B75FF]" />
                    Incident overview
                  </CardTitle>

                  <CardDescription>
                    Persisted incident information retrieved from the FixLoop API.
                  </CardDescription>
                </div>

                {canUpdateIncident && !isEditing && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleEditStart}
                    disabled={savingStatus || savingDetails}
                  >
                    <Edit3 className="h-4 w-4" />
                    Edit incident
                  </Button>
                )}
              </div>
            </CardHeader>

            <CardContent>
              {isEditing ? (
                <form onSubmit={handleDetailsUpdate} className="space-y-5">
                  <div>
                    <label htmlFor="edit-title" className={labelClass}>
                      Incident title
                    </label>

                    <input
                      id="edit-title"
                      name="title"
                      value={editForm.title}
                      onChange={handleEditChange}
                      minLength={4}
                      maxLength={200}
                      required
                      disabled={savingDetails}
                      className={fieldClass}
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      {editForm.title.length}/200 characters
                    </p>
                  </div>

                  <div>
                    <label htmlFor="edit-service" className={labelClass}>
                      Affected service
                    </label>

                    <input
                      id="edit-service"
                      name="service_name"
                      value={editForm.service_name}
                      onChange={handleEditChange}
                      maxLength={100}
                      required
                      disabled={savingDetails}
                      className={fieldClass}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="edit-environment" className={labelClass}>
                        Environment
                      </label>

                      <select
                        id="edit-environment"
                        name="environment"
                        value={editForm.environment}
                        onChange={handleEditChange}
                        disabled={savingDetails}
                        className={fieldClass}
                      >
                        {ENVIRONMENTS.map((environment) => (
                          <option key={environment} value={environment}>
                            {environment.charAt(0).toUpperCase() + environment.slice(1)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="edit-severity" className={labelClass}>
                        Severity
                      </label>

                      <select
                        id="edit-severity"
                        name="severity"
                        value={editForm.severity}
                        onChange={handleEditChange}
                        disabled={savingDetails}
                        className={fieldClass}
                      >
                        {SEVERITIES.map((severity) => (
                          <option key={severity} value={severity}>
                            {severity.charAt(0).toUpperCase() + severity.slice(1)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="edit-summary" className={labelClass}>
                      Symptoms and incident details
                    </label>

                    <textarea
                      id="edit-summary"
                      name="summary"
                      value={editForm.summary}
                      onChange={handleEditChange}
                      minLength={1}
                      maxLength={10000}
                      rows={6}
                      required
                      disabled={savingDetails}
                      className={`${fieldClass} resize-y leading-relaxed`}
                    />

                    <p className="mt-1 text-xs text-slate-500">
                      {editForm.summary.length}/10,000 characters
                    </p>
                  </div>

                  <div>
                    <label htmlFor="edit-deployment" className={labelClass}>
                      Deployment reference
                    </label>

                    <input
                      id="edit-deployment"
                      name="deployment_ref"
                      value={editForm.deployment_ref}
                      onChange={handleEditChange}
                      maxLength={200}
                      disabled={savingDetails}
                      placeholder="Optional deployment ID or version"
                      className={fieldClass}
                    />
                  </div>

                  {editError && (
                    <p role="alert" className="text-sm text-red-400">
                      {editError}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-3 border-t border-white/[0.08] pt-4">
                    <Button
                      type="submit"
                      disabled={savingDetails || savingStatus}
                    >
                      {savingDetails ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      {savingDetails ? 'Saving changes...' : 'Save changes'}
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      disabled={savingDetails}
                      onClick={handleEditCancel}
                    >
                      <X className="h-4 w-4" />
                      Cancel
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="space-y-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <Server className="h-4 w-4" />
                        Affected service
                      </div>

                      <p className="mt-2 font-medium text-white">
                        {incident.service_name}
                      </p>
                    </div>

                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <ShieldAlert className="h-4 w-4" />
                        Environment
                      </div>

                      <p className="mt-2 font-medium capitalize text-white">
                        {incident.environment}
                      </p>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-medium text-slate-200">
                      Symptoms and incident details
                    </h3>

                    <div className="mt-2 whitespace-pre-wrap rounded-xl border border-white/[0.08] bg-[#090B12] p-4 text-sm leading-relaxed text-slate-300">
                      {incident.summary || 'No incident description provided.'}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-medium text-slate-200">
                      Deployment reference
                    </h3>

                    <p className="mt-2 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 font-mono text-sm text-slate-300">
                      {incident.deployment_ref || 'No deployment reference provided'}
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Evidence and observations */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <FlaskConical className="h-4 w-4 text-[#8B75FF]" />
                    Evidence & observations
                  </CardTitle>

                  <CardDescription>
                    Collect logs, traces, metrics, deployment changes and investigation notes.
                  </CardDescription>
                </div>

                <Badge tone="violet">
                  {observationsPagination.total || 0} recorded
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-6">
              {canUpdateIncident ? (
                <form
                  onSubmit={handleCreateObservation}
                  className="space-y-4 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4"
                >
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Add investigation evidence
                    </h3>
                    <p className="mt-1 text-xs text-slate-400">
                      Record an observation against this incident.
                    </p>
                  </div>

                  <div>
                    <label htmlFor="observation-type" className={labelClass}>
                      Evidence type
                    </label>

                    <select
                      id="observation-type"
                      value={observationType}
                      onChange={(event) => {
                        setObservationType(event.target.value);
                        setObservationError('');
                        setObservationSuccess('');
                      }}
                      disabled={savingObservation}
                      className={fieldClass}
                    >
                      {OBSERVATION_TYPES.map((type) => (
                        <option key={type.value} value={type.value}>
                          {type.label}
                        </option>
                      ))}
                    </select>

                    <p className="mt-1 text-xs text-slate-500">
                      {getObservationType(observationType).description}
                    </p>
                  </div>

                  <div>
                    <label htmlFor="observation-content" className={labelClass}>
                      Observation content
                    </label>

                    <textarea
                      id="observation-content"
                      value={observationContent}
                      onChange={(event) => {
                        setObservationContent(event.target.value);
                        setObservationError('');
                        setObservationSuccess('');
                      }}
                      rows={5}
                      maxLength={10000}
                      required
                      disabled={savingObservation}
                      placeholder="Describe what you observed. Include relevant timestamps, error messages, metric values or findings..."
                      className={`${fieldClass} resize-y leading-relaxed`}
                    />

                    <div className="mt-1 flex justify-end">
                      <span className="text-xs text-slate-500">
                        {observationContent.length}/10,000
                      </span>
                    </div>
                  </div>

                  {observationError && (
                    <p role="alert" className="text-sm text-red-400">
                      {observationError}
                    </p>
                  )}

                  {observationSuccess && (
                    <p role="status" className="flex items-center gap-2 text-sm text-emerald-400">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      {observationSuccess}
                    </p>
                  )}

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      disabled={savingObservation || !observationContent.trim()}
                    >
                      {savingObservation ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      {savingObservation ? 'Adding evidence...' : 'Add observation'}
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-xs leading-relaxed text-slate-400">
                  Your workspace role allows you to view investigation evidence but not add or modify it.
                </div>
              )}

              <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Observation timeline
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Observations are displayed in chronological order.
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={retryObservations}
                    disabled={observationsLoading}
                  >
                    {observationsLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    Refresh
                  </Button>
                </div>

                {observationsLoading ? (
                  <div className="flex items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.02] py-10">
                    <Loader2 className="h-5 w-5 animate-spin text-[#8B75FF]" />
                    <span className="ml-3 text-sm text-slate-400">
                      Loading observations...
                    </span>
                  </div>
                ) : observationsError ? (
                  <div role="alert" className="rounded-xl border border-red-500/20 bg-red-500/5 p-4">
                    <p className="text-sm text-red-300">{observationsError}</p>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="mt-3"
                      onClick={retryObservations}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Try again
                    </Button>
                  </div>
                ) : observations.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.015] px-5 py-10 text-center">
                    <FileText className="mx-auto h-8 w-8 text-slate-500" />
                    <h4 className="mt-3 text-sm font-medium text-white">
                      No observations yet
                    </h4>
                    <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-400">
                      Evidence and investigation notes added to this incident will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-0">
                    {observations.map((observation, index) => {
                      const type = getObservationType(observation.observation_type);
                      const TypeIcon = type.icon;

                      return (
                        <div
                          key={observation.id}
                          className="relative flex gap-3 pb-6 last:pb-0"
                        >
                          <div className="relative flex w-9 shrink-0 justify-center">
                            <div className="z-10 flex h-9 w-9 items-center justify-center rounded-xl border border-[#8B75FF]/20 bg-[#8B75FF]/10">
                              <TypeIcon className="h-4 w-4 text-[#B6A7FF]" />
                            </div>

                            {index !== observations.length - 1 && (
                              <div className="absolute top-10 bottom-0 w-px bg-white/10" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-medium text-white">
                                {type.label}
                              </span>
                              <span className="text-xs text-slate-500">
                                {formatDate(observation.created_at)}
                              </span>
                            </div>

                            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-300">
                              {observation.content}
                            </p>

                            <div className="mt-3 border-t border-white/[0.06] pt-2">
                              <span className="text-xs text-slate-500">
                                Added by workspace member
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {!observationsLoading &&
                  !observationsError &&
                  observationsPagination.totalPages > 1 && (
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
                      <p className="text-xs text-slate-400">
                        Page {observationsPagination.page || observationsPage} of{' '}
                        {observationsPagination.totalPages}
                        {' · '}
                        {observationsPagination.total} observations
                      </p>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={observationsPage <= 1}
                          onClick={() => setObservationsPage((page) => Math.max(1, page - 1))}
                        >
                          <ChevronLeft className="h-4 w-4" />
                          Previous
                        </Button>

                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={observationsPage >= observationsPagination.totalPages}
                          onClick={() => setObservationsPage((page) => page + 1)}
                        >
                          Next
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  )}
              </div>
            </CardContent>
          </Card>

          {/* Investigation hypotheses */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Lightbulb className="h-4 w-4 text-[#B6A7FF]" />
                    Investigation hypotheses
                  </CardTitle>
                  <CardDescription>
                    Track possible root causes, test them against evidence and record conclusions.
                  </CardDescription>
                </div>

                <Badge tone="violet">
                  {hypothesesPagination.total || 0} hypotheses
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-6">
              {canUpdateIncident ? (
                <form
                  onSubmit={handleCreateHypothesis}
                  className="space-y-4 rounded-xl border border-[#8B75FF]/20 bg-[#8B75FF]/[0.04] p-4"
                >
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Propose a root-cause hypothesis
                    </h3>
                    <p className="mt-1 text-xs text-slate-400">
                      Start with a testable explanation. You can update its status as the investigation progresses.
                    </p>
                  </div>

                  <div>
                    <label htmlFor="hypothesis-statement" className={labelClass}>
                      Hypothesis statement
                    </label>

                    <textarea
                      id="hypothesis-statement"
                      value={hypothesisStatement}
                      onChange={(event) => {
                        setHypothesisStatement(event.target.value);
                        setHypothesisCreateError('');
                        setHypothesisCreateSuccess('');
                      }}
                      rows={3}
                      minLength={4}
                      maxLength={5000}
                      required
                      disabled={savingHypothesis}
                      placeholder="Example: Database connection pool exhaustion caused the increased API latency."
                      className={`${fieldClass} resize-y leading-relaxed`}
                    />

                    <div className="mt-1 flex justify-end">
                      <span className="text-xs text-slate-500">
                        {hypothesisStatement.length}/5,000
                      </span>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="hypothesis-evidence" className={labelClass}>
                      Supporting evidence summary
                      <span className="ml-1 font-normal text-slate-500">
                        (optional)
                      </span>
                    </label>

                    <textarea
                      id="hypothesis-evidence"
                      value={hypothesisEvidence}
                      onChange={(event) => {
                        setHypothesisEvidence(event.target.value);
                        setHypothesisCreateError('');
                        setHypothesisCreateSuccess('');
                      }}
                      rows={3}
                      maxLength={10000}
                      disabled={savingHypothesis}
                      placeholder="What observations support this hypothesis?"
                      className={`${fieldClass} resize-y leading-relaxed`}
                    />

                    <div className="mt-1 flex justify-end">
                      <span className="text-xs text-slate-500">
                        {hypothesisEvidence.length}/10,000 characters
                      </span>
                    </div>
                  </div>

                  {hypothesisCreateError && (
                    <p role="alert" className="text-sm text-red-400">
                      {hypothesisCreateError}
                    </p>
                  )}

                  {hypothesisCreateSuccess && (
                    <p role="status" className="flex items-center gap-2 text-sm text-emerald-400">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      {hypothesisCreateSuccess}
                    </p>
                  )}

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      disabled={savingHypothesis || hypothesisStatement.trim().length < 4}
                    >
                      {savingHypothesis ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      {savingHypothesis ? 'Creating hypothesis...' : 'Create hypothesis'}
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-xs leading-relaxed text-slate-400">
                  Your workspace role allows you to view hypotheses but not create or update them.
                </div>
              )}

              <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Hypothesis register
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Each hypothesis has an independent investigation status.
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={retryHypotheses}
                    disabled={hypothesesLoading}
                  >
                    {hypothesesLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    Refresh
                  </Button>
                </div>

                {hypothesesLoading ? (
                  <div className="flex items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.02] py-10">
                    <Loader2 className="h-5 w-5 animate-spin text-[#8B75FF]" />
                    <span className="ml-3 text-sm text-slate-400">
                      Loading hypotheses...
                    </span>
                  </div>
                ) : hypothesesError ? (
                  <div role="alert" className="rounded-xl border border-red-500/20 bg-red-500/5 p-4">
                    <p className="text-sm text-red-300">{hypothesesError}</p>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="mt-3"
                      onClick={retryHypotheses}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Try again
                    </Button>
                  </div>
                ) : hypotheses.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.015] px-5 py-10 text-center">
                    <Lightbulb className="mx-auto h-8 w-8 text-slate-500" />
                    <h4 className="mt-3 text-sm font-medium text-white">
                      No hypotheses proposed yet
                    </h4>
                    <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-400">
                      Add a possible root cause above to start a structured investigation.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {hypotheses.map((hypothesis) => {
                      const draft = hypothesisDrafts[hypothesis.id] || {
                        status: hypothesis.status,
                        failure_reason: hypothesis.failure_reason || '',
                      };

                      const terminal = isTerminalHypothesis(hypothesis.status);
                      const availableStatuses = getAvailableHypothesisStatuses(
                        hypothesis.status
                      );
                      const updating = updatingHypothesisId === hypothesis.id;

                      return (
                        <div
                          key={hypothesis.id}
                          className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex min-w-0 items-start gap-3">
                              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#8B75FF]/20 bg-[#8B75FF]/10">
                                <CircleDot className="h-4 w-4 text-[#B6A7FF]" />
                              </div>

                              <div className="min-w-0">
                                <p className="text-xs text-slate-500">
                                  Hypothesis
                                </p>
                                <p className="mt-1 break-words text-sm font-medium leading-relaxed text-white">
                                  {hypothesis.statement}
                                </p>
                              </div>
                            </div>

                            <Badge tone={getStatusTone(hypothesis.status)}>
                              {hypothesis.status}
                            </Badge>
                          </div>

                          {hypothesis.evidence_summary && (
                            <div className="mt-4 rounded-lg border border-white/[0.06] bg-[#090B12] p-3">
                              <p className="text-xs font-medium text-slate-400">
                                Supporting evidence
                              </p>
                              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-300">
                                {hypothesis.evidence_summary}
                              </p>
                            </div>
                          )}

                          {hypothesis.failure_reason && (
                            <div className="mt-3 rounded-lg border border-red-500/15 bg-red-500/[0.04] p-3">
                              <p className="text-xs font-medium text-red-300">
                                Failure reason / conclusion
                              </p>
                              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-300">
                                {hypothesis.failure_reason}
                              </p>
                            </div>
                          )}

                          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/[0.06] pt-3 text-xs text-slate-500">
                            <span>
                              Created {formatDate(hypothesis.created_at)}
                            </span>
                            {hypothesis.updated_at && (
                              <span>
                                Updated {formatDate(hypothesis.updated_at)}
                              </span>
                            )}
                          </div>

                          {canUpdateIncident && (
                            <div className="mt-4 space-y-3 border-t border-white/[0.06] pt-4">
                              <div>
                                <label
                                  htmlFor={`hypothesis-status-${hypothesis.id}`}
                                  className={labelClass}
                                >
                                  Update status
                                </label>

                                <select
                                  id={`hypothesis-status-${hypothesis.id}`}
                                  value={draft.status}
                                  onChange={(event) =>
                                    handleHypothesisDraftChange(
                                      hypothesis.id,
                                      'status',
                                      event.target.value
                                    )
                                  }
                                  disabled={updating || terminal}
                                  className={fieldClass}
                                >
                                  {availableStatuses.map((status) => (
                                    <option key={status} value={status}>
                                      {status.charAt(0).toUpperCase() + status.slice(1)}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              {['disproven', 'abandoned'].includes(draft.status) && (
                                <div>
                                  <label
                                    htmlFor={`hypothesis-failure-${hypothesis.id}`}
                                    className={labelClass}
                                  >
                                    Failure reason / conclusion
                                  </label>

                                  <textarea
                                    id={`hypothesis-failure-${hypothesis.id}`}
                                    value={draft.failure_reason}
                                    onChange={(event) =>
                                      handleHypothesisDraftChange(
                                        hypothesis.id,
                                        'failure_reason',
                                        event.target.value
                                      )
                                    }
                                    rows={3}
                                    maxLength={5000}
                                    required
                                    disabled={updating || terminal}
                                    placeholder="Explain why this hypothesis was disproven or abandoned..."
                                    className={`${fieldClass} resize-y leading-relaxed`}
                                  />
                                  <p className="mt-1 text-xs text-slate-500">
                                    {draft.failure_reason.length}/5,000 characters
                                  </p>
                                </div>
                              )}

                              {terminal && (
                                <p className="text-xs leading-relaxed text-slate-500">
                                  This hypothesis has reached a terminal state. Its status and conclusion are locked.
                                </p>
                              )}

                              {hypothesisUpdateErrors[hypothesis.id] && (
                                <p role="alert" className="text-sm text-red-400">
                                  {hypothesisUpdateErrors[hypothesis.id]}
                                </p>
                              )}

                              {hypothesisUpdateSuccess[hypothesis.id] && (
                                <p role="status" className="flex items-center gap-2 text-sm text-emerald-400">
                                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                                  {hypothesisUpdateSuccess[hypothesis.id]}
                                </p>
                              )}

                              {!terminal && (
                                <div className="flex justify-end">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    disabled={
                                      updating ||
                                      (
                                        draft.status === hypothesis.status &&
                                        (draft.failure_reason || '') ===
                                          (hypothesis.failure_reason || '')
                                      )
                                    }
                                    onClick={() => handleHypothesisUpdate(hypothesis)}
                                  >
                                    {updating ? (
                                      <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                      <Save className="h-4 w-4" />
                                    )}
                                    {updating ? 'Saving...' : 'Save hypothesis'}
                                  </Button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {!hypothesesLoading &&
                  !hypothesesError &&
                  hypothesesPagination.totalPages > 1 && (
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
                      <p className="text-xs text-slate-400">
                        Page {hypothesesPagination.page || hypothesesPage} of{' '}
                        {hypothesesPagination.totalPages}
                        {' · '}
                        {hypothesesPagination.total} hypotheses
                      </p>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={hypothesesPage <= 1}
                          onClick={() =>
                            setHypothesesPage((page) => Math.max(1, page - 1))
                          }
                        >
                          <ChevronLeft className="h-4 w-4" />
                          Previous
                        </Button>

                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={
                            hypothesesPage >= hypothesesPagination.totalPages
                          }
                          onClick={() => setHypothesesPage((page) => page + 1)}
                        >
                          Next
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  )}
              </div>
            </CardContent>
          </Card>

          {/* Deterministic investigation assessment */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <BrainCircuit className="h-4 w-4 text-[#B6A7FF]" />
                    Investigation assessment
                  </CardTitle>
                  <CardDescription>
                    A deterministic, read-only review of available evidence and investigation gaps.
                  </CardDescription>
                </div>

                <Badge tone="violet">
                  Evidence assessment
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-5">
              <div className="rounded-xl border border-[#8B75FF]/20 bg-[#8B75FF]/[0.05] p-4">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#B6A7FF]" />
                  <div>
                    <p className="text-sm font-medium text-white">
                      Evidence support, not an automated root-cause verdict
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                      This assessment summarizes recorded observations, evidence coverage and existing hypotheses.
                      It does not modify investigation records or confirm a root cause. An engineer must review the evidence.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-white">
                    Run evidence assessment
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Uses the latest persisted observations and hypotheses for this incident.
                  </p>
                </div>

                <Button
                  type="button"
                  size="sm"
                  onClick={handleRunInvestigationAnalysis}
                  disabled={analysisLoading || !incident || !activeOrganizationId}
                >
                  {analysisLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  {analysisLoading
                    ? 'Analyzing evidence...'
                    : investigationAnalysis
                      ? 'Refresh assessment'
                      : 'Run assessment'}
                </Button>
              </div>

              {analysisError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-500/20 bg-red-500/5 p-4"
                >
                  <p className="text-sm text-red-300">{analysisError}</p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="mt-3"
                    onClick={handleRunInvestigationAnalysis}
                    disabled={analysisLoading}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Try again
                  </Button>
                </div>
              )}

              {analysisLoading && !investigationAnalysis && (
                <div className="flex items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.02] py-8">
                  <Loader2 className="h-5 w-5 animate-spin text-[#8B75FF]" />
                  <span className="ml-3 text-sm text-slate-400">
                    Reviewing recorded evidence...
                  </span>
                </div>
              )}

              {!investigationAnalysis && !analysisLoading && !analysisError && (
                <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.015] px-5 py-9 text-center">
                  <BrainCircuit className="mx-auto h-8 w-8 text-slate-500" />
                  <h4 className="mt-3 text-sm font-medium text-white">
                    No assessment generated yet
                  </h4>
                  <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-400">
                    Run the assessment to review evidence coverage, recorded hypotheses and suggested next evidence to collect.
                  </p>
                </div>
              )}

              {investigationAnalysis && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-4">
                    <div>
                      <p className="text-xs text-slate-500">Assessment type</p>
                      <p className="mt-1 text-sm font-medium text-slate-200">
                        {formatAssessmentLabel(
                          investigationAnalysis.assessment?.analysis_type || 'deterministic_evidence_assessment'
                        )}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-500">Generated</p>
                      <p className="mt-1 text-xs text-slate-300">
                        {formatDate(investigationAnalysis.assessment?.generated_at)}
                      </p>
                    </div>
                  </div>

                  <section>
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-white">
                        Evidence coverage
                      </h3>
                      <Badge tone="violet">
                        {getAssessmentEntries(
                          investigationAnalysis.assessment?.evidence_coverage
                        ).length} categories
                      </Badge>
                    </div>

                    {getAssessmentEntries(
                      investigationAnalysis.assessment?.evidence_coverage
                    ).length === 0 ? (
                      <p className="rounded-lg bg-white/[0.02] p-3 text-xs text-slate-400">
                        No evidence coverage details were returned.
                      </p>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {getAssessmentEntries(
                          investigationAnalysis.assessment?.evidence_coverage
                        ).map(([key, value]) => (
                          <div
                            key={key}
                            className="min-w-0 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3"
                          >
                            <p className="text-xs font-medium text-slate-300">
                              {formatAssessmentLabel(key)}
                            </p>
                            <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-400">
                              {formatAssessmentValue(value)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {investigationAnalysis.assessment?.observation_type_counts !== undefined && (
                    <section>
                      <h3 className="mb-3 text-sm font-semibold text-white">
                        Recorded evidence counts
                      </h3>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {getAssessmentEntries(
                          investigationAnalysis.assessment.observation_type_counts
                        ).map(([key, value]) => (
                          <div
                            key={key}
                            className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#090B12] px-3 py-2.5"
                          >
                            <span className="text-xs text-slate-400">
                              {formatAssessmentLabel(key)}
                            </span>
                            <span className="font-mono text-sm text-white">
                              {formatAssessmentValue(value)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  <section>
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-white">
                        Hypothesis review
                      </h3>
                      <Badge tone="warning">
                        Engineer review required
                      </Badge>
                    </div>

                    {Array.isArray(investigationAnalysis.assessment?.hypotheses) &&
                    investigationAnalysis.assessment.hypotheses.length > 0 ? (
                      <div className="space-y-2">
                        {investigationAnalysis.assessment.hypotheses.map((item, index) => (
                          <div
                            key={item.id || `${item.statement || 'hypothesis'}-${index}`}
                            className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-medium text-white">
                                {item.statement || `Hypothesis ${index + 1}`}
                              </p>
                              <Badge tone="warning">
                                {formatAssessmentLabel(
                                  item.assessment_status || 'requires_engineer_review'
                                )}
                              </Badge>
                            </div>
                            {item.status && (
                              <p className="mt-2 text-xs text-slate-400">
                                Current status: {item.status}
                              </p>
                            )}
                            {item.evidence_summary && (
                              <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-400">
                                {item.evidence_summary}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-lg bg-white/[0.02] p-3 text-xs text-slate-400">
                        No hypotheses were included in this assessment.
                      </p>
                    )}
                  </section>

                  <section>
                    <h3 className="mb-3 text-sm font-semibold text-white">
                      Suggested next steps
                    </h3>
                    {getAssessmentEntries(
                      investigationAnalysis.assessment?.suggestions
                    ).length > 0 ? (
                      <div className="space-y-2">
                        {getAssessmentEntries(
                          investigationAnalysis.assessment.suggestions
                        ).map(([key, value], index) => (
                          <div
                            key={`${key}-${index}`}
                            className="flex gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3"
                          >
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#8B75FF]/10 text-xs font-semibold text-[#B6A7FF]">
                              {index + 1}
                            </span>
                            <div className="min-w-0">
                              {typeof value === 'object' && value !== null ? (
                                <>
                                  {value.title && (
                                    <p className="text-xs font-medium text-white">
                                      {value.title}
                                    </p>
                                  )}
                                  <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-400">
                                    {formatAssessmentValue(
                                      value.description || value.message || value.recommendation || value
                                    )}
                                  </p>
                                </>
                              ) : (
                                <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-300">
                                  {formatAssessmentValue(value)}
                                </p>
                              )}
                              {Array.isArray(investigationAnalysis.assessment.suggestions) && key !== `item_${index + 1}` && (
                                <p className="mt-1 text-[10px] text-slate-600">
                                  {formatAssessmentLabel(key)}
                                </p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-lg bg-white/[0.02] p-3 text-xs text-slate-400">
                        No additional suggestions were returned.
                      </p>
                    )}
                  </section>

                  {getAssessmentEntries(
                    investigationAnalysis.assessment?.limitations
                  ).length > 0 && (
                    <section className="rounded-xl border border-amber-500/15 bg-amber-500/[0.04] p-4">
                      <h3 className="text-sm font-semibold text-amber-200">
                        Assessment limitations
                      </h3>
                      <div className="mt-2 space-y-2">
                        {getAssessmentEntries(
                          investigationAnalysis.assessment.limitations
                        ).map(([key, value], index) => (
                          <p
                            key={`${key}-${index}`}
                            className="whitespace-pre-wrap break-words text-xs leading-relaxed text-amber-100/70"
                          >
                            {typeof value === 'object' && value !== null
                              ? formatAssessmentValue(value)
                              : formatAssessmentValue(value)}
                          </p>
                        ))}
                      </div>
                    </section>
                  )}

                  {(investigationAnalysis.metadata?.observations_truncated ||
                    investigationAnalysis.metadata?.hypotheses_truncated) && (
                    <div className="rounded-xl border border-amber-500/15 bg-amber-500/[0.04] p-3 text-xs leading-relaxed text-amber-200/80">
                      The assessment was generated from a limited result set. Some older observations or hypotheses may not be included.
                    </div>
                  )}

                  <p className="border-t border-white/[0.08] pt-3 text-[11px] leading-relaxed text-slate-500">
                    Read-only assessment. Existing observations, hypotheses and investigation history were not changed by this analysis.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* NEW: Investigation history / audit timeline */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <History className="h-4 w-4 text-[#B6A7FF]" />
                    Investigation history
                  </CardTitle>
                  <CardDescription>
                    An audit trail of recorded incident and investigation events.
                  </CardDescription>
                </div>

                <Badge tone="violet">
                  {historyPagination.total || 0} events
                </Badge>
              </div>
            </CardHeader>

            <CardContent>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Audit timeline
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Events are ordered from newest to oldest.
                  </p>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={retryHistory}
                  disabled={historyLoading}
                >
                  {historyLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Refresh history
                </Button>
              </div>

              {historyLoading ? (
                <div className="flex items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.02] py-10">
                  <Loader2 className="h-5 w-5 animate-spin text-[#8B75FF]" />
                  <span className="ml-3 text-sm text-slate-400">
                    Loading investigation history...
                  </span>
                </div>
              ) : historyError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-red-500/20 bg-red-500/5 p-4"
                >
                  <p className="text-sm text-red-300">{historyError}</p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="mt-3"
                    onClick={retryHistory}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Try again
                  </Button>
                </div>
              ) : history.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.015] px-5 py-10 text-center">
                  <History className="mx-auto h-8 w-8 text-slate-500" />
                  <h4 className="mt-3 text-sm font-medium text-white">
                    No history recorded yet
                  </h4>
                  <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-400">
                    Incident changes, evidence additions and hypothesis updates will appear here when recorded.
                  </p>
                </div>
              ) : (
                <div className="space-y-0">
                  {history.map((event, index) => {
                    const details = getHistoryEventDetails(event.event_type);
                    const EventIcon = details.icon;
                    const payloadEntries = getHistoryPayloadEntries(event.payload);

                    return (
                      <div
                        key={event.id}
                        className="relative flex gap-3 pb-6 last:pb-0"
                      >
                        <div className="relative flex w-9 shrink-0 justify-center">
                          <div className="z-10 flex h-9 w-9 items-center justify-center rounded-xl border border-[#8B75FF]/20 bg-[#8B75FF]/10">
                            <EventIcon className="h-4 w-4 text-[#B6A7FF]" />
                          </div>

                          {index !== history.length - 1 && (
                            <div className="absolute top-10 bottom-0 w-px bg-white/10" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-medium text-white">
                                {details.label}
                              </p>
                              <p className="mt-1 text-xs text-slate-400">
                                {details.description}
                              </p>
                            </div>

                            <span className="shrink-0 text-xs text-slate-500">
                              {formatDate(event.created_at)}
                            </span>
                          </div>

                          {payloadEntries.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              {payloadEntries.map(([key, value]) => (
                                <div
                                  key={key}
                                  className="rounded-lg border border-white/[0.06] bg-[#090B12] px-3 py-2"
                                >
                                  <p className="text-[10px] uppercase tracking-wide text-slate-500">
                                    {key.replace(/_/g, ' ')}
                                  </p>
                                  <p className="mt-1 break-words text-xs text-slate-300">
                                    {formatHistoryValue(value)}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                            <span className="text-xs text-slate-500">
                              {event.actor_id
                                ? 'Recorded by workspace member'
                                : 'System event'}
                            </span>

                            <span className="font-mono text-[10px] text-slate-600">
                              {event.event_type}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {!historyLoading &&
                !historyError &&
                historyPagination.totalPages > 1 && (
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
                    <p className="text-xs text-slate-400">
                      Page {historyPagination.page || historyPage} of{' '}
                      {historyPagination.totalPages}
                      {' · '}
                      {historyPagination.total} events
                    </p>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={historyPage <= 1}
                        onClick={() =>
                          setHistoryPage((page) => Math.max(1, page - 1))
                        }
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Previous
                      </Button>

                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={historyPage >= historyPagination.totalPages}
                        onClick={() => setHistoryPage((page) => page + 1)}
                      >
                        Next
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
            </CardContent>
          </Card>
        </div>

        {/* Right sidebar */}
        <div className="space-y-6 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[#8B75FF]" />
                Manage incident status
              </CardTitle>

              <CardDescription>
                Update the current lifecycle state of this incident.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <div>
                <label
                  htmlFor="incident-status"
                  className="mb-2 block text-sm font-medium text-slate-300"
                >
                  Incident status
                </label>

                <select
                  id="incident-status"
                  value={statusDraft}
                  onChange={(event) => {
                    setStatusDraft(event.target.value);
                    setStatusError('');
                    setStatusSuccess('');
                  }}
                  disabled={!canUpdateIncident || savingStatus || savingDetails}
                  className={fieldClass}
                >
                  {INCIDENT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status.charAt(0).toUpperCase() + status.slice(1)}
                    </option>
                  ))}
                </select>
              </div>

              {canUpdateIncident ? (
                <Button
                  variant="secondary"
                  block
                  disabled={
                    savingStatus ||
                    savingDetails ||
                    statusDraft === incident.status
                  }
                  onClick={handleStatusUpdate}
                >
                  {savingStatus ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  {savingStatus ? 'Saving status...' : 'Save status'}
                </Button>
              ) : (
                <p className="text-xs leading-relaxed text-slate-400">
                  Your workspace role does not allow incident updates.
                </p>
              )}

              {statusError && (
                <p role="alert" className="text-sm text-red-400">
                  {statusError}
                </p>
              )}

              {statusSuccess && (
                <p role="status" className="flex items-center gap-2 text-sm text-emerald-400">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {statusSuccess}
                </p>
              )}

              <div className="border-t border-white/[0.08] pt-3">
                <p className="text-xs text-slate-500">Current status</p>
                <div className="mt-2">
                  <Badge tone={getStatusTone(incident.status)}>
                    {incident.status}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>

                    <Card glass>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BrainCircuit className="h-4 w-4 text-[#8B75FF]" />
                Resolution & Hindsight
              </CardTitle>
              <CardDescription>
                Verify incident fixes and retain trusted engineering knowledge.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {resolutionLoading ? (
                <div className="flex items-center gap-2 py-5 text-sm text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading resolution...
                </div>
              ) : resolutionError ? (
                <div className="rounded-xl border border-red-500/20 bg-red-500/[0.05] p-3">
                  <p className="text-sm text-red-300">{resolutionError}</p>
                </div>
              ) : resolution ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-400">
                      Resolution status
                    </span>
                    <Badge
                      tone={
                        resolution.verification_status === 'verified'
                          ? 'success'
                          : 'warning'
                      }
                    >
                      {resolution.verification_status}
                    </Badge>
                  </div>

                  <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#090B12] p-4">
                    <div>
                      <p className="text-xs font-medium text-slate-500">
                        Root cause
                      </p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-200">
                        {resolution.root_cause}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-medium text-slate-500">
                        Resolution steps
                      </p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-200">
                        {resolution.resolution_steps}
                      </p>
                    </div>

                    {resolution.preventive_actions && (
                      <div>
                        <p className="text-xs font-medium text-slate-500">
                          Preventive actions
                        </p>
                        <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-200">
                          {resolution.preventive_actions}
                        </p>
                      </div>
                    )}
                  </div>

                  {resolution.verification_status !== 'verified' ? (
                    <div className="space-y-3">
                      <p className="text-xs leading-relaxed text-slate-400">
                        This resolution is still a draft. An organization
                        owner or admin must verify it before it can be
                        retained as trusted knowledge.
                      </p>

                      {['owner', 'admin'].includes(activeOrganizationRole) && (
                        <Button
                          type="button"
                          className="w-full"
                          onClick={handleVerifyResolution}
                          disabled={resolutionVerifying}
                        >
                          {resolutionVerifying ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4" />
                          )}
                          Verify resolution
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="rounded-xl border border-emerald-500/15 bg-emerald-500/[0.04] p-3">
                        <div className="flex items-center gap-2 text-sm font-medium text-emerald-300">
                          <CheckCircle2 className="h-4 w-4" />
                          Verified resolution
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          This resolution passed verification and is eligible
                          for trusted Hindsight retention.
                        </p>
                      </div>

                      {['owner', 'admin'].includes(activeOrganizationRole) && (
                        <Button
                          type="button"
                          className="w-full"
                          onClick={handleRetainResolution}
                          disabled={retentionLoading}
                        >
                          {retentionLoading ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <BrainCircuit className="h-4 w-4" />
                          )}
                          Retain in Hindsight
                        </Button>
                      )}

                      {retentionResult && (
                        <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                          <p className="text-xs font-medium text-slate-300">
                            Hindsight retention
                          </p>
                          <p className="mt-1 text-sm text-slate-400">
                            {retentionResult.alreadyRetained
                              ? 'Already retained'
                              : retentionResult.event?.status ||
                                'Submitted'}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <form
                  onSubmit={handleCreateResolution}
                  className="space-y-3"
                >
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Confirmed hypothesis
                    </label>
                    <select
                      value={resolutionForm.confirmed_hypothesis_id}
                      onChange={(event) =>
                        setResolutionForm((previous) => ({
                          ...previous,
                          confirmed_hypothesis_id: event.target.value,
                        }))
                      }
                      required
                      disabled={!canUpdateIncident || resolutionSaving}
                      className="w-full rounded-lg border border-white/10 bg-[#090B12] px-3 py-2.5 text-sm text-white outline-none focus:border-[#8B75FF]"
                    >
                      <option value="">Select a confirmed hypothesis</option>
                      {hypotheses
                        .filter((item) => item.status === 'confirmed')
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.statement}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Root cause
                    </label>
                    <textarea
                      value={resolutionForm.root_cause}
                      onChange={(event) =>
                        setResolutionForm((previous) => ({
                          ...previous,
                          root_cause: event.target.value,
                        }))
                      }
                      required
                      maxLength={10000}
                      rows={3}
                      disabled={!canUpdateIncident || resolutionSaving}
                      placeholder="Describe the verified root cause..."
                      className="w-full resize-y rounded-lg border border-white/10 bg-[#090B12] px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-600 focus:border-[#8B75FF]"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Resolution steps
                    </label>
                    <textarea
                      value={resolutionForm.resolution_steps}
                      onChange={(event) =>
                        setResolutionForm((previous) => ({
                          ...previous,
                          resolution_steps: event.target.value,
                        }))
                      }
                      required
                      maxLength={10000}
                      rows={3}
                      disabled={!canUpdateIncident || resolutionSaving}
                      placeholder="Describe how the issue was resolved..."
                      className="w-full resize-y rounded-lg border border-white/10 bg-[#090B12] px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-600 focus:border-[#8B75FF]"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Preventive actions
                      <span className="ml-1 text-slate-500">(optional)</span>
                    </label>
                    <textarea
                      value={resolutionForm.preventive_actions}
                      onChange={(event) =>
                        setResolutionForm((previous) => ({
                          ...previous,
                          preventive_actions: event.target.value,
                        }))
                      }
                      maxLength={10000}
                      rows={2}
                      disabled={!canUpdateIncident || resolutionSaving}
                      placeholder="How can this issue be prevented?"
                      className="w-full resize-y rounded-lg border border-white/10 bg-[#090B12] px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-600 focus:border-[#8B75FF]"
                    />
                  </div>

                  {!canUpdateIncident ? (
                    <p className="text-xs text-slate-500">
                      You need engineer, admin, or owner permissions to
                      create a resolution.
                    </p>
                  ) : (
                    <Button
                      type="submit"
                      className="w-full"
                      disabled={
                        resolutionSaving ||
                        !hypotheses.some(
                          (item) => item.status === 'confirmed'
                        )
                      }
                    >
                      {resolutionSaving ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      Create draft resolution
                    </Button>
                  )}

                  {!hypotheses.some(
                    (item) => item.status === 'confirmed'
                  ) && (
                    <p className="text-xs text-amber-300/80">
                      Confirm an investigation hypothesis before creating
                      a resolution.
                    </p>
                  )}
                </form>
              )}

              {resolutionActionError && (
                <p className="rounded-lg border border-red-500/20 bg-red-500/[0.05] p-3 text-xs text-red-300">
                  {resolutionActionError}
                </p>
              )}

              {resolutionActionSuccess && (
                <p className="rounded-lg border border-emerald-500/15 bg-emerald-500/[0.04] p-3 text-xs text-emerald-300">
                  {resolutionActionSuccess}
                </p>
              )}

              <p className="border-t border-white/[0.08] pt-3 text-[11px] leading-relaxed text-slate-500">
                Only verified resolutions linked to confirmed hypotheses
                can become trusted Hindsight memories.
              </p>
            </CardContent>
          </Card> 
                  </div>
      </div>
    </div>
  );
}
