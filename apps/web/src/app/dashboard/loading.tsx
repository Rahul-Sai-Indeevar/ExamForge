export default function DashboardLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="space-y-2">
        <div className="h-7 w-56 animate-pulse rounded-md bg-white/6" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded-md bg-white/4" />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="card-surface h-24 animate-pulse rounded-xl bg-white/[0.02]" />
        ))}
      </div>

      <div className="space-y-2">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="card-surface flex h-16 animate-pulse items-center rounded-xl bg-white/[0.02]"
          />
        ))}
      </div>
    </div>
  );
}
