
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BrainCircuit,
  CheckCircle2,
  Eye,
  FlaskConical,
  Info,
  Server,
  ShieldAlert,
  ArrowRight,
} from 'lucide-react';

import { AuroraBackground } from '../../components/ui/AuroraBackground';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/Card';
import { PublicHeader } from '../../components/layout/PublicHeader';
import { PublicFooter } from '../../components/layout/PublicFooter';
import { SYNTHETIC_DEMO_CASES } from '../../data/demoCases';

const SEVERITY_TONES = {
  Critical: 'rose',
  High: 'amber',
  Medium: 'indigo',
};

export function DemoPage() {
  const [selectedId, setSelectedId] = useState(SYNTHETIC_DEMO_CASES[0].id);

  const activeCase =
    SYNTHETIC_DEMO_CASES.find((item) => item.id === selectedId) ||
    SYNTHETIC_DEMO_CASES[0];

  return (
    <div className="relative flex min-h-screen flex-col">
      <AuroraBackground intensity="default" />
      <PublicHeader />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8">

        {/* Judge Demo Entry Banner */}
        <div className="mb-8 rounded-2xl border border-[#7C5CFF]/35 bg-[#7C5CFF]/10 p-4 sm:p-5">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#7C5CFF]/40 bg-[#7C5CFF]/20 text-[#C4B8FF]">
                <Eye className="h-5 w-5" />
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base font-semibold text-white">
                    FixLoop AI — Judge Demo
                  </h1>
                  <Badge tone="violet">
                    Isolated Demonstration
                  </Badge>
                </div>

                <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-300">
                  Explore how FixLoop AI helps engineering teams understand
                  incidents, investigate root causes, track failed hypotheses,
                  verify resolutions, and preserve engineering knowledge.
                  The examples below are static synthetic data.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <Link to="/demo/start">
                <Button size="sm">
                  Launch Interactive Demo
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>

              <Link to="/signup">
                <Button size="sm" variant="secondary">
                  Create Real Workspace
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* Interactive Demo Information */}
        <div className="mb-8 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/[0.08] bg-[#0E111B]/85 p-4">
            <ShieldAlert className="mb-2 h-5 w-5 text-violet-300" />
            <p className="text-sm font-semibold text-white">
              Investigate
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Examine incident evidence and evaluate root-cause hypotheses.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#0E111B]/85 p-4">
            <CheckCircle2 className="mb-2 h-5 w-5 text-emerald-300" />
            <p className="text-sm font-semibold text-white">
              Resolve & Verify
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Record corrective actions and verify resolution outcomes.
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#0E111B]/85 p-4">
            <BrainCircuit className="mb-2 h-5 w-5 text-indigo-300" />
            <p className="text-sm font-semibold text-white">
              Learn & Remember
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Explore the engineering-memory workflow and retained lessons.
            </p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">

          {/* Synthetic Case List */}
          <div className="space-y-3 lg:col-span-4">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Synthetic Software Incidents
              </h2>

              <span className="text-xs text-slate-500">
                {SYNTHETIC_DEMO_CASES.length} examples
              </span>
            </div>

            {SYNTHETIC_DEMO_CASES.map((item) => {
              const isSelected = item.id === activeCase.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition-all ${
                    isSelected
                      ? 'border-[#7C5CFF]/60 bg-[#7C5CFF]/12 shadow-glow'
                      : 'border-white/[0.08] bg-[#0E111B]/85 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-[#B6A7FF]">
                      {item.id}
                    </span>

                    <Badge tone={SEVERITY_TONES[item.severity] || 'neutral'}>
                      {item.severity}
                    </Badge>
                  </div>

                  <p className="mt-2 text-sm font-semibold text-white">
                    {item.title}
                  </p>

                  <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
                    <Server className="h-3.5 w-3.5 text-slate-500" />
                    <span>{item.service}</span>
                    <span>•</span>
                    <span>{item.environment}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Case Inspector */}
          <div className="space-y-6 lg:col-span-8">
            <Card glass>
              <CardHeader className="border-b border-white/[0.08] pb-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Badge tone="neutral">
                      Read-Only Synthetic Preview
                    </Badge>

                    <Badge tone="violet">
                      {activeCase.reportedAt}
                    </Badge>
                  </div>

                  <span className="font-mono text-xs text-slate-400">
                    {activeCase.service} / {activeCase.environment}
                  </span>
                </div>

                <CardTitle className="mt-3 text-xl">
                  {activeCase.title}
                </CardTitle>

                <CardDescription className="text-slate-300">
                  {activeCase.symptom}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-6 pt-6">

                {/* Evidence */}
                <div>
                  <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <ShieldAlert className="h-4 w-4 text-[#8B75FF]" />
                    Incident Understanding & Telemetry Signals
                  </h3>

                  <ul className="mt-3 space-y-2">
                    {activeCase.signals.map((signal) => (
                      <li
                        key={signal}
                        className="rounded-xl border border-white/[0.06] bg-[#090B12] px-3.5 py-2.5 text-sm text-slate-200"
                      >
                        {signal}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Hypotheses */}
                <div>
                  <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <FlaskConical className="h-4 w-4 text-indigo-400" />
                    Hypothesis Tracking & Failed Investigation Awareness
                  </h3>

                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {activeCase.hypotheses.map((hypothesis) => (
                      <div
                        key={hypothesis.label}
                        className="rounded-xl border border-white/[0.07] bg-[#090B12] p-3.5"
                      >
                        <p className="text-sm font-medium text-white">
                          {hypothesis.label}
                        </p>

                        <p className="mt-1.5 text-xs text-slate-400">
                          {hypothesis.outcome}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Resolution */}
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    Verified Root Cause & Resolution (Synthetic Example)
                  </div>

                  <p className="mt-2 text-sm leading-relaxed text-slate-200">
                    {activeCase.resolution}
                  </p>
                </div>

                {/* Memory Disclosure */}
                <div className="rounded-xl border border-[#7C5CFF]/30 bg-[#7C5CFF]/10 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C4B8FF]">
                      <BrainCircuit className="h-4 w-4" />
                      Engineering Memory Preview
                    </span>

                    <Badge tone="neutral">
                      Architectural Preview
                    </Badge>
                  </div>

                  <p className="mt-2 text-sm leading-relaxed text-slate-200">
                    {activeCase.memoryLesson}
                  </p>

                  <p className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-400">
                    <Info className="h-3.5 w-3.5 shrink-0 text-[#8B75FF]" />
                    This is a static synthetic note illustrating the planned
                    Hindsight memory workflow. It does not demonstrate a live
                    Hindsight API connection.
                  </p>
                </div>

              </CardContent>
            </Card>
          </div>
        </div>

        {/* Bottom CTA */}
        <div className="mt-8 rounded-2xl border border-white/[0.08] bg-[#0E111B]/85 p-6 text-center sm:p-8">
          <BrainCircuit className="mx-auto mb-3 h-8 w-8 text-violet-300" />

          <h2 className="text-lg font-semibold text-white">
            Ready to investigate an incident?
          </h2>

          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-400">
            Enter the isolated interactive workspace to explore the incident
            investigation and resolution workflow.
          </p>

          <Link to="/demo/start" className="mt-5 inline-block">
            <Button>
              Start Interactive Demo
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
        </div>

      </main>

      <PublicFooter />
    </div>
  );
}
