/**
 * Subtle layered obsidian + indigo/violet aurora background.
 */
export function AuroraBackground({ intensity = 'default', className = '' }) {
  const glowOpacity = intensity === 'vivid' ? 'opacity-90' : 'opacity-65';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#07080D] ${className}`}
    >
      <div className="absolute inset-0 bg-grid-subtle opacity-60" />

      <div
        className={`animate-aurora absolute -top-40 left-1/2 h-[540px] w-[780px] -translate-x-1/2 rounded-full bg-[radial-gradient(circle_at_center,rgba(124,92,255,0.22),rgba(79,70,229,0.08)_45%,transparent_72%)] blur-3xl ${glowOpacity}`}
      />

      <div
        className={`animate-aurora absolute -bottom-48 right-[-10%] h-[460px] w-[620px] rounded-full bg-[radial-gradient(circle_at_center,rgba(139,117,255,0.16),rgba(59,130,246,0.05)_50%,transparent_72%)] blur-3xl ${glowOpacity}`}
        style={{ animationDelay: '-6s' }}
      />

      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#07080D]/40 to-[#07080D]" />
    </div>
  );
}
