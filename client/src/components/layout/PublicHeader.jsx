import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X, PlayCircle } from 'lucide-react';
import { BrandLogo } from '../ui/BrandLogo';
import { Button } from '../ui/Button';
import { useAuth } from '../../context/AuthContext';

export function PublicHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#07080D]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <BrandLogo to="/" />

        <nav className="hidden items-center gap-7 text-sm text-slate-300 md:flex">
          <a href="/#how-fixloop-learns" className="transition-colors hover:text-white">
            How It Learns
          </a>
          <a href="/#features" className="transition-colors hover:text-white">
            Capabilities
          </a>
          <a href="/#workflow" className="transition-colors hover:text-white">
            Workflow
          </a>
          <Link
            to="/demo"
            className="inline-flex items-center gap-1.5 font-medium text-[#B6A7FF] transition-colors hover:text-white"
          >
            <PlayCircle className="h-4 w-4" />
            Judge Demo
          </Link>
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <Link to="/dashboard">
              <Button size="sm">Open Dashboard</Button>
            </Link>
          ) : (
            <>
              <Link to="/login">
                <Button variant="ghost" size="sm">
                  Sign In
                </Button>
              </Link>
              <Link to="/signup">
                <Button size="sm">Get Started</Button>
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          className="rounded-xl p-2 text-slate-300 hover:bg-white/[0.06] hover:text-white md:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-white/[0.06] bg-[#0B0D14] px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3 text-sm">
            <a
              href="/#how-fixloop-learns"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2 text-slate-300 hover:bg-white/[0.04] hover:text-white"
            >
              How It Learns
            </a>
            <a
              href="/#features"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2 text-slate-300 hover:bg-white/[0.04] hover:text-white"
            >
              Capabilities
            </a>
            <a
              href="/#workflow"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2 text-slate-300 hover:bg-white/[0.04] hover:text-white"
            >
              Workflow
            </a>
            <Link
              to="/demo"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2 font-medium text-[#B6A7FF] hover:bg-white/[0.04]"
            >
              Judge Demo
            </Link>
            <div className="mt-2 flex flex-col gap-2 border-t border-white/[0.06] pt-3">
              {user ? (
                <Link to="/dashboard" onClick={() => setMobileOpen(false)}>
                  <Button className="w-full">Open Dashboard</Button>
                </Link>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMobileOpen(false)}>
                    <Button variant="secondary" className="w-full">
                      Sign In
                    </Button>
                  </Link>
                  <Link to="/signup" onClick={() => setMobileOpen(false)}>
                    <Button className="w-full">Get Started</Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
