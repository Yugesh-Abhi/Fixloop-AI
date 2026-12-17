import { AuroraBackground } from './AuroraBackground';
import { BrandLogo } from './BrandLogo';

/**
 * Full-screen branded loading state with animated aurora backdrop.
 */
export function LoadingScreen({ message = 'Initializing FixLoop workspace...' }) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-6 text-center">
      <AuroraBackground intensity="vivid" />

      <div className="glass-panel relative flex flex-col items-center gap-5 rounded-3xl px-10 py-9 shadow-glass">
        <div className="relative">
          <div className="absolute -inset-3 rounded-2xl bg-[#7C5CFF]/20 blur-xl animate-pulse-soft" />
          <BrandLogo to={null} size="lg" className="relative" />
        </div>

        <div className="flex items-center gap-3">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#8B75FF] opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#7C5CFF]" />
          </span>
          <p className="text-sm font-medium text-slate-300">{message}</p>
        </div>

        <div className="h-1 w-44 overflow-hidden rounded-full bg-white/[0.06]">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-[#7C5CFF] via-[#8B75FF] to-indigo-500" />
        </div>
      </div>
    </div>
  );
}
