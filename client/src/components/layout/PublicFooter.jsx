import { Link } from 'react-router-dom';
import { BrandLogo } from '../ui/BrandLogo';

export function PublicFooter() {
  return (
    <footer className="border-t border-white/[0.06] bg-[#07080D]/90">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <BrandLogo to="/" />
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-400">
              The Self-Learning Software Incident Intelligence Platform for software engineering
              teams, developers, and DevOps engineers—architected around Hindsight persistent
              memory by Vectorize.
            </p>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Platform
            </h4>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-400">
              <li>
                <a href="/#how-fixloop-learns" className="transition-colors hover:text-white">
                  How FixLoop Learns
                </a>
              </li>
              <li>
                <a href="/#features" className="transition-colors hover:text-white">
                  Capabilities
                </a>
              </li>
              <li>
                <Link to="/demo" className="transition-colors hover:text-white">
                  Read-Only Judge Demo
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Access
            </h4>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-400">
              <li>
                <Link to="/login" className="transition-colors hover:text-white">
                  Sign In
                </Link>
              </li>
              <li>
                <Link to="/signup" className="transition-colors hover:text-white">
                  Create Account
                </Link>
              </li>
              <li>
                <Link to="/dashboard" className="transition-colors hover:text-white">
                  Workspace Dashboard
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-white/[0.06] pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} FixLoop AI. Self-Learning Software Incident Intelligence Platform.</p>
          <p>Phase 1 Foundation — Hindsight architectural preview (not yet integrated)</p>
        </div>
      </div>
    </footer>
  );
}
