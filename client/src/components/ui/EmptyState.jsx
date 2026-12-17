export function EmptyState({ icon: Icon, title, description, action, badge }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.015] px-6 py-12 text-center">
      {Icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#7C5CFF]/25 bg-[#7C5CFF]/10 text-[#8B75FF]">
          <Icon className="h-6 w-6" />
        </div>
      )}
      {badge && <div className="mb-2.5">{badge}</div>}
      <h4 className="text-base font-semibold text-white">{title}</h4>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-400">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
