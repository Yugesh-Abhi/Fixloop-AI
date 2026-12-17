const TONE_CLASSES = {
  violet: 'border-[#7C5CFF]/35 bg-[#7C5CFF]/12 text-[#C4B8FF]',
  indigo: 'border-indigo-400/30 bg-indigo-500/12 text-indigo-200',
  emerald: 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200',
  amber: 'border-amber-400/30 bg-amber-500/12 text-amber-200',
  rose: 'border-rose-400/30 bg-rose-500/12 text-rose-200',
  neutral: 'border-white/10 bg-white/[0.04] text-slate-300',
};

export function Badge({ children, tone = 'neutral', className = '' }) {
  const toneClass = TONE_CLASSES[tone] || TONE_CLASSES.neutral;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${toneClass} ${className}`}
    >
      {children}
    </span>
  );
}
