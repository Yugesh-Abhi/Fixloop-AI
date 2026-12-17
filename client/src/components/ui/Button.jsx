import { Loader2 } from 'lucide-react';

const VARIANT_CLASSES = {
  primary:
    'bg-gradient-to-r from-[#7C5CFF] to-indigo-600 text-white shadow-glow hover:from-[#8B75FF] hover:to-indigo-500 border border-white/10',
  secondary:
    'bg-white/[0.06] text-slate-100 hover:bg-white/[0.11] border border-white/10',
  outline:
    'bg-transparent text-slate-200 hover:bg-white/[0.05] border border-white/15 hover:border-[#7C5CFF]/50',
  ghost:
    'bg-transparent text-slate-300 hover:text-white hover:bg-white/[0.05] border border-transparent',
  danger:
    'bg-rose-500/15 text-rose-200 hover:bg-rose-500/25 border border-rose-500/30',
};

const SIZE_CLASSES = {
  sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-10 px-4 text-sm rounded-xl gap-2',
  lg: 'h-11 px-5 text-sm rounded-xl gap-2',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  ...props
}) {
  const variantClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary;
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-medium transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFF]/70 disabled:cursor-not-allowed disabled:opacity-50 ${variantClass} ${sizeClass} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
