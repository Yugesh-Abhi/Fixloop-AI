import { Link } from 'react-router-dom';

/**
 * FixLoop AI brand emblem and wordmark.
 */
export function BrandLogo({ to = '/', size = 'md', showTag = false, className = '' }) {
  const iconDimensions = size === 'lg' ? 'h-10 w-10' : size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const textSize = size === 'lg' ? 'text-xl' : size === 'sm' ? 'text-base' : 'text-lg';

  const content = (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div
        className={`relative flex ${iconDimensions} items-center justify-center rounded-xl bg-gradient-to-br from-[#7C5CFF] via-[#6B4EFF] to-indigo-600 shadow-glow ring-1 ring-white/15`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="h-5 w-5 text-white"
          aria-hidden="true"
        >
          <path
            d="M8.5 15.5C6.567 15.5 5 13.933 5 12C5 10.067 6.567 8.5 8.5 8.5C10.5 8.5 11.7 10.2 12 12C12.3 13.8 13.5 15.5 15.5 15.5C17.433 15.5 19 13.933 19 12C19 10.067 17.433 8.5 15.5 8.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="15.5" cy="8.5" r="1.5" fill="currentColor" />
        </svg>
      </div>
      <div className="flex items-center gap-2">
        <span className={`font-semibold tracking-tight text-white ${textSize}`}>
          FixLoop <span className="text-[#8B75FF]">AI</span>
        </span>
        {showTag && (
          <span className="rounded-md border border-[#7C5CFF]/30 bg-[#7C5CFF]/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#B6A7FF]">
            Foundation
          </span>
        )}
      </div>
    </div>
  );

  if (!to) return content;
  return (
    <Link to={to} className="inline-flex items-center focus:outline-none">
      {content}
    </Link>
  );
}
