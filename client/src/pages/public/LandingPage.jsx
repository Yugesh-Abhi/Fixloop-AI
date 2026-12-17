import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  GitBranch,
  Layers,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TerminalSquare,
} from 'lucide-react';
import { AuroraBackground } from '../../components/ui/AuroraBackground';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { PublicHeader } from '../../components/layout/PublicHeader';
import { PublicFooter } from '../../components/layout/PublicFooter';

const LEARNING_STEPS = [
  {
    step: '01',
    title: 'Incident Understanding',
    description:
      'Capture production symptoms, stack traces, service metadata, and deployment diffs so software engineers and DevOps teams start with structured context.',
    icon: TerminalSquare,
  },
  {
    step: '02',
    title: 'Investigation Hypothesis Tracking',
    description:
      'Log every hypothesis tested—preserving failed investigation paths alongside active leads so teams avoid repeating dead-end debugging.',
    icon: GitBranch,
  },
  {
    step: '03',
    title: 'Verified Root-Cause Recording',
    description:
      'Document the confirmed software root cause and exact remediation steps once service health and telemetry recover.',
    icon: CheckCircle2,
  },
  {
    step: '04',
    title: 'Persistent Engineering Memory',
    description:
      'Architectural goal: retain validated lessons in Hindsight persistent memory so future incidents enable historical incident retrieval before guesswork begins.',
    icon: BrainCircuit,
  },
];

const CAPABILITIES = [
  {
    title: 'Historical Incident Retrieval & Learning',
    description:
      'Designed so developers and DevOps engineers learn from previous incidents—retrieving relevant past software failures, deployment patterns, and verified fixes.',
    icon: Layers,
  },
  {
    title: 'Failed Investigation Awareness',
    description:
      'Track disproven hypotheses as explicitly as winning fixes, giving on-call engineers immediate visibility into what already failed under similar symptoms.',
    icon: ShieldCheck,
  },
  {
    title: 'Persistent Memory via Hindsight',
    description:
      'Architected around Vectorize Hindsight (planned for upcoming integration) so engineering troubleshooting knowledge compounds across teams instead of disappearing in chat threads.',
    icon: BrainCircuit,
  },
  {
    title: 'Verified Root-Cause & Hypothesis Loops',
    description:
      'Turn incident understanding, hypothesis tracking, and confirmed root-cause recording into a living, self-learning software incident playbook.',
    icon: RefreshCw,
  },
];

export function LandingPage() {
  return (
    <div className="relative flex min-h-screen flex-col">
      <AuroraBackground intensity="vivid" />
      <PublicHeader />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="mx-auto max-w-7xl px-4 pb-20 pt-16 sm:px-6 sm:pt-24 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <Badge tone="violet" className="mb-6">
                <Sparkles className="h-3.5 w-3.5" />
                Architectural Preview • Built Around Vectorize Hindsight
              </Badge>

              <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl lg:text-6xl lg:leading-[1.08]">
                Software incident intelligence that{' '}
                <span className="bg-gradient-to-r from-[#8B75FF] via-[#7C5CFF] to-indigo-400 bg-clip-text text-transparent">
                  learns from every outage.
                </span>
              </h1>

              <p className="mt-6 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                FixLoop AI is the Self-Learning Software Incident Intelligence Platform for software
                engineering teams, developers, and DevOps engineers. Capture incident understanding,
                track investigation hypotheses and failed paths, and record verified root causes into
                persistent engineering memory.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link to="/demo">
                  <Button size="lg">
                    <PlayCircle className="h-4 w-4" />
                    Explore Judge Demo
                  </Button>
                </Link>
                <Link to="/signup">
                  <Button variant="secondary" size="lg">
                    Create Workspace
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link to="/login">
                  <Button variant="ghost" size="lg">
                    Sign In
                  </Button>
                </Link>
              </div>

              <div className="mt-10 grid max-w-xl grid-cols-3 gap-4 border-t border-white/[0.08] pt-7">
                <div>
                  <p className="text-xs uppercase tracking-wider text-slate-500">Memory Design</p>
                  <p className="mt-1 text-sm font-semibold text-slate-200">Hindsight Preview</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wider text-slate-500">Learning Loop</p>
                  <p className="mt-1 text-sm font-semibold text-slate-200">Signal → Fix → Recall</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wider text-slate-500">Target Teams</p>
                  <p className="mt-1 text-sm font-semibold text-slate-200">Devs &amp; DevOps</p>
                </div>
              </div>
            </div>

            {/* Conceptual Visual Architecture Card */}
            <div className="lg:col-span-5">
              <Card glass className="relative overflow-hidden p-6 sm:p-7">
                <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#7C5CFF]/20 blur-3xl" />

                <div className="relative space-y-5">
                  <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
                    <div className="flex items-center gap-2.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#7C5CFF]" />
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        The FixLoop Learning Cycle
                      </span>
                    </div>
                    <Badge tone="indigo">Architecture Preview</Badge>
                  </div>

                  <div className="space-y-3">
                    <div className="rounded-xl border border-white/[0.07] bg-[#090B12]/90 p-3.5">
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>1. Incident Understanding</span>
                        <span className="font-mono text-[#B6A7FF]">incident.open</span>
                      </div>
                      <p className="mt-1.5 text-sm font-medium text-white">
                        Application logs, stack traces, service diffs, and failure signals
                      </p>
                    </div>

                    <div className="rounded-xl border border-white/[0.07] bg-[#090B12]/90 p-3.5">
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>2. Hypothesis &amp; Failed Path Tracking</span>
                        <span className="font-mono text-indigo-300">hypotheses.log</span>
                      </div>
                      <p className="mt-1.5 text-sm font-medium text-white">
                        Failed investigations &amp; verified root causes captured together
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#7C5CFF]/35 bg-[#7C5CFF]/10 p-3.5">
                      <div className="flex items-center justify-between text-xs text-[#C4B8FF]">
                        <span>3. Hindsight Memory (Planned Integration)</span>
                        <span className="font-mono">architecture.preview</span>
                      </div>
                      <p className="mt-1.5 text-sm font-medium text-white">
                        Persistent engineering memory for historical incident retrieval
                      </p>
                    </div>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </section>

        {/* How FixLoop Learns */}
        <section id="how-fixloop-learns" className="border-t border-white/[0.06] py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <Badge tone="violet">Self-Learning Loop</Badge>
              <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                How FixLoop learns from software incidents
              </h2>
              <p className="mt-3 text-base leading-relaxed text-slate-400">
                Incident tickets and chat threads bury why a fix worked—or which hypotheses failed.
                FixLoop structures software debugging into a feedback loop designed to compound
                across future outages.
              </p>
            </div>

            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {LEARNING_STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <Card key={item.step} className="group hover:border-[#7C5CFF]/35">
                    <CardContent className="pt-6">
                      <div className="flex items-center justify-between">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#7C5CFF]/30 bg-[#7C5CFF]/10 text-[#8B75FF]">
                          <Icon className="h-5 w-5" />
                        </div>
                        <span className="font-mono text-xs font-medium text-slate-500">
                          {item.step}
                        </span>
                      </div>
                      <h3 className="mt-5 text-base font-semibold text-white">{item.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-400">
                        {item.description}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* Capabilities / Features */}
        <section id="features" className="border-t border-white/[0.06] py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <Badge tone="indigo">Core Capabilities</Badge>
                <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                  Built for developers, SREs, and DevOps teams
                </h2>
              </div>
              <Link to="/demo">
                <Button variant="outline">
                  Inspect Synthetic Incidents
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-2">
              {CAPABILITIES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <Card key={feature.title} glass className="p-6 hover:border-[#7C5CFF]/35">
                    <div className="flex items-start gap-4">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-[#8B75FF]">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-white">{feature.title}</h3>
                        <p className="mt-2 text-sm leading-relaxed text-slate-400">
                          {feature.description}
                        </p>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works Workflow */}
        <section id="workflow" className="border-t border-white/[0.06] py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <Card glass className="overflow-hidden p-8 sm:p-10">
              <div className="grid items-center gap-8 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <Badge tone="violet">Workflow Overview</Badge>
                  <h2 className="mt-4 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                    From production outage triage to persistent engineering memory
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
                    Open a software incident case when services degrade, track hypotheses and failed
                    investigations as you debug, and record the verified root cause. As Hindsight
                    integration is added in upcoming phases, engineering teams will retrieve relevant
                    historical incidents automatically.
                  </p>
                </div>

                <div className="flex flex-col gap-3 lg:col-span-5 lg:items-end">
                  <Link to="/demo" className="w-full sm:w-auto">
                    <Button size="lg" className="w-full sm:w-auto">
                      <PlayCircle className="h-4 w-4" />
                      Launch Read-Only Judge Demo
                    </Button>
                  </Link>
                  <Link to="/signup" className="w-full sm:w-auto">
                    <Button variant="secondary" size="lg" className="w-full sm:w-auto">
                      Get Started with FixLoop
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </div>
              </div>
            </Card>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
