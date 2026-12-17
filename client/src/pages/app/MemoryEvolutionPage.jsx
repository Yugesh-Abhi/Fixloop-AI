import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrainCircuit, Layers, RefreshCw, Sparkles } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { fetchServerHealth } from '../../services/healthService';

export function MemoryEvolutionPage() {
  const [hindsightStatus, setHindsightStatus] = useState('checking');

  useEffect(() => {
    let active = true;
    fetchServerHealth()
      .then((data) => {
        if (active) {
          setHindsightStatus(data?.integrations?.hindsightMemory || 'pending_integration');
        }
      })
      .catch(() => {
        if (active) setHindsightStatus('server_unreachable');
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-white">Memory Evolution</h1>
            <Badge tone="violet">Hindsight Integration Pending</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Track how resolved troubleshooting cases evolve into durable Hindsight memory.
          </p>
        </div>

        <Badge tone="indigo">Backend status: {hindsightStatus}</Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card glass>
          <CardContent className="pt-6">
            <Layers className="h-5 w-5 text-[#8B75FF]" />
            <h2 className="mt-3 text-sm font-semibold text-white">Episodic Case Traces</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Raw symptoms, environment diffs, and disproven hypotheses captured per incident.
            </p>
          </CardContent>
        </Card>

        <Card glass>
          <CardContent className="pt-6">
            <RefreshCw className="h-5 w-5 text-indigo-400" />
            <h2 className="mt-3 text-sm font-semibold text-white">Pattern Consolidation</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Distillation of repeated root causes across services into reusable troubleshooting
              insights.
            </p>
          </CardContent>
        </Card>

        <Card glass>
          <CardContent className="pt-6">
            <Sparkles className="h-5 w-5 text-[#B6A7FF]" />
            <h2 className="mt-3 text-sm font-semibold text-white">Recall Confidence</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Verification signals that strengthen proven remediation strategies over time.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Hindsight Memory Stream</CardTitle>
          <CardDescription>
            Live memory nodes and retention events will populate after Hindsight integration.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={BrainCircuit}
            badge={<Badge tone="neutral">Phase 1 Foundation</Badge>}
            title="Hindsight memory engine not yet connected"
            description="No synthetic memory metrics are shown here as live data. Connect Hindsight in the next phase to inspect real memory evolution."
            action={
              <Link to="/demo">
                <Button variant="secondary" size="sm">
                  View Conceptual Example in Judge Demo
                </Button>
              </Link>
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
