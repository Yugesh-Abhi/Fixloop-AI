import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

/**
 * Accessible form input with optional icon, validation error, and password visibility toggle.
 */
export function Input({
  id,
  label,
  type = 'text',
  error,
  hint,
  icon: Icon,
  showPasswordToggle = false,
  className = '',
  ...props
}) {
  const [visible, setVisible] = useState(false);
  const resolvedType = type === 'password' && showPasswordToggle && visible ? 'text' : type;

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-slate-200">
          {label}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <Icon
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
        )}
        <input
          id={id}
          type={resolvedType}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={`h-11 w-full rounded-xl border bg-[#0A0D16] text-sm text-white placeholder:text-slate-500 transition-colors focus:outline-none focus:ring-2 ${
            Icon ? 'pl-10' : 'pl-3.5'
          } ${showPasswordToggle && type === 'password' ? 'pr-11' : 'pr-3.5'} ${
            error
              ? 'border-rose-500/60 focus:border-rose-400 focus:ring-rose-500/20'
              : 'border-white/10 hover:border-white/20 focus:border-[#7C5CFF] focus:ring-[#7C5CFF]/25'
          } ${className}`}
          {...props}
        />
        {showPasswordToggle && type === 'password' && (
          <button
            type="button"
            onClick={() => setVisible((prev) => !prev)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C5CFF]"
          >
            {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} className="text-xs text-rose-400" role="alert">
          {error}
        </p>
      )}
      {!error && hint && (
        <p id={`${id}-hint`} className="text-xs text-slate-500">
          {hint}
        </p>
      )}
    </div>
  );
}
