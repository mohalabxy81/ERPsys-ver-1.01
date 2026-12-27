/**
 * Reusable layout-matched skeleton placeholders (`animate-pulse`)
 * so async views show the page shape immediately instead of plain text or blank screens.
 */

export function KpiGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse"
      aria-hidden="true"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="bg-[var(--surface)] rounded-2xl border border-[var(--border)] p-5 space-y-3 shadow-[var(--shadow-card)]"
        >
          <div className="flex items-center justify-between">
            <div className="h-3.5 w-28 bg-slate-200 rounded" />
            <div className="size-8 rounded-lg bg-slate-100" />
          </div>
          <div className="h-7 w-32 bg-slate-200 rounded" />
          <div className="h-3 w-24 bg-slate-100 rounded" />
        </div>
      ))}
    </div>
  );
}

export function TableCardSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div
      className="bg-[var(--surface)] rounded-2xl border border-[var(--border)] shadow-[var(--shadow-card)] overflow-hidden animate-pulse"
      aria-hidden="true"
    >
      <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4">
        <div className="h-4 w-44 bg-slate-200 rounded" />
        <div className="h-3.5 w-20 bg-slate-100 rounded" />
      </div>
      <div className="divide-y divide-[var(--border-subtle)]">
        <div
          className="grid gap-4 px-4 py-3 bg-[var(--surface-muted)]"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: cols }).map((_, i) => (
            <div key={i} className="h-3 w-16 bg-slate-200 rounded" />
          ))}
        </div>
        {Array.from({ length: rows }).map((_, r) => (
          <div
            key={r}
            className="grid gap-4 px-4 py-3.5 items-center"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: cols }).map((_, c) => (
              <div
                key={c}
                className={`h-3.5 rounded ${c === 0 ? "w-24 bg-slate-200" : "w-full max-w-[140px] bg-slate-100"}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="جاري تحميل لوحة التحكم">
      <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border)] p-5 animate-pulse shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-4 w-48 bg-slate-200 rounded" />
            <div className="h-3 w-72 bg-slate-100 rounded" />
          </div>
          <div className="h-9 w-28 bg-slate-200 rounded-xl" />
        </div>
      </div>
      <KpiGridSkeleton count={4} />
      <KpiGridSkeleton count={4} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-pulse">
        <div className="lg:col-span-2 bg-[var(--surface)] rounded-2xl border border-[var(--border)] shadow-[var(--shadow-card)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
            <div className="h-4 w-44 bg-slate-200 rounded" />
            <div className="h-3.5 w-16 bg-slate-100 rounded" />
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {[1, 2, 3].map((i) => (
              <div key={i} className="p-5 space-y-3">
                <div className="flex justify-between gap-3">
                  <div className="space-y-2 flex-1">
                    <div className="h-3.5 w-28 bg-slate-200 rounded" />
                    <div className="h-4 w-64 bg-slate-200 rounded" />
                    <div className="h-3 w-48 bg-slate-100 rounded" />
                  </div>
                  <div className="h-5 w-28 bg-slate-200 rounded" />
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full" />
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-6">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="bg-[var(--surface)] rounded-2xl border border-[var(--border)] p-5 space-y-3 shadow-[var(--shadow-card)]"
            >
              <div className="h-4 w-36 bg-slate-200 rounded" />
              <div className="h-14 w-full bg-slate-100 rounded-xl" />
              <div className="h-14 w-full bg-slate-100 rounded-xl" />
            </div>
          ))}
        </div>
      </div>
      <TableCardSkeleton rows={5} cols={6} />
    </div>
  );
}

export function FieldPageSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" role="status" aria-label="جاري تحميل العمليات الميدانية">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-72 bg-slate-200 rounded-lg" />
          <div className="h-4 w-96 max-w-full bg-slate-100 rounded" />
        </div>
        <div className="h-9 w-36 bg-slate-200 rounded-lg" />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
            <div className="h-3.5 w-24 bg-slate-200 rounded" />
            <div className="h-6 w-12 bg-slate-200 rounded" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[1, 2].map((i) => (
          <div key={i} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="h-4 w-48 bg-slate-200 rounded" />
            <div className="h-16 w-full bg-slate-100 rounded-lg" />
            <div className="h-16 w-full bg-slate-100 rounded-lg" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="h-4 w-36 bg-slate-200 rounded" />
            <div className="h-12 w-full bg-slate-100 rounded-lg" />
            <div className="h-12 w-full bg-slate-100 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ModulePageSkeleton({
  kpiCount = 4,
  tableCols = 5,
  tableRows = 6,
}: {
  kpiCount?: number;
  tableCols?: number;
  tableRows?: number;
}) {
  return (
    <div className="space-y-6" role="status" aria-label="جاري تحميل الصفحة">
      <div className="flex flex-wrap items-center justify-between gap-4 animate-pulse">
        <div className="space-y-2">
          <div className="h-7 w-64 bg-slate-200 rounded-lg" />
          <div className="h-4 w-80 max-w-full bg-slate-100 rounded" />
        </div>
        <div className="h-9 w-32 bg-slate-200 rounded-lg" />
      </div>
      {kpiCount > 0 && <KpiGridSkeleton count={kpiCount} />}
      <TableCardSkeleton rows={tableRows} cols={tableCols} />
    </div>
  );
}
