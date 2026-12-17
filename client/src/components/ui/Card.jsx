export function Card({ children, glass = false, className = '', ...props }) {
  const surfaceClass = glass
    ? 'glass-panel shadow-glass'
    : 'bg-[#0E111B]/90 border border-white/[0.08]';

  return (
    <div
      className={`rounded-2xl transition-colors duration-200 ${surfaceClass} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '' }) {
  return <div className={`px-6 pt-6 pb-3 ${className}`}>{children}</div>;
}

export function CardTitle({ children, className = '' }) {
  return <h3 className={`text-base font-semibold tracking-tight text-white ${className}`}>{children}</h3>;
}

export function CardDescription({ children, className = '' }) {
  return <p className={`mt-1 text-sm text-slate-400 ${className}`}>{children}</p>;
}

export function CardContent({ children, className = '' }) {
  return <div className={`px-6 pb-6 ${className}`}>{children}</div>;
}
