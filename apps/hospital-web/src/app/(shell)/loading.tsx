export default function ShellLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading workspace"
      className="animate-pulse"
    >
      <span className="sr-only">Loading workspace…</span>

      {/* PageHeader skeleton */}
      <div className="mb-8 border-b border-line pb-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 space-y-2.5">
            <div className="h-3 w-24 rounded-[var(--radius-sm)] bg-sunken" />
            <div className="h-7 w-60 rounded-[var(--radius-sm)] bg-raised sm:h-8 sm:w-72" />
            <div className="h-4 w-80 max-w-full rounded-[var(--radius-sm)] bg-sunken" />
          </div>
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-28 rounded-[var(--radius-sm)] border border-line bg-raised" />
          </div>
        </div>
      </div>

      {/* 4-card StatGrid skeleton */}
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="rounded-[var(--radius-md)] border border-line bg-raised p-5 shadow-[var(--lift-sm)]"
          >
            <div className="h-3 w-24 rounded-[var(--radius-sm)] bg-sunken" />
            <div className="mt-3 h-8 w-20 rounded-[var(--radius-sm)] bg-sunken" />
            <div className="mt-3 h-3 w-32 rounded-[var(--radius-sm)] bg-sunken" />
          </div>
        ))}
      </div>

      {/* Main SectionCard skeleton */}
      <div className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-raised shadow-[var(--lift-sm)]">
        <div className="flex items-center justify-between gap-3 border-b border-line bg-band/50 px-5 py-3.5">
          <div className="space-y-1.5">
            <div className="h-4 w-40 rounded-[var(--radius-sm)] bg-sunken" />
            <div className="h-3 w-56 rounded-[var(--radius-sm)] bg-sunken" />
          </div>
          <div className="h-7 w-20 rounded-[var(--radius-sm)] bg-sunken" />
        </div>
        <div className="divide-y divide-line p-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <div
              key={index}
              className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
            >
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-3.5 w-48 max-w-full rounded-[var(--radius-sm)] bg-sunken" />
                <div className="h-3 w-72 max-w-full rounded-[var(--radius-sm)] bg-sunken" />
              </div>
              <div className="h-6 w-16 shrink-0 rounded-[var(--radius-sm)] bg-sunken" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
