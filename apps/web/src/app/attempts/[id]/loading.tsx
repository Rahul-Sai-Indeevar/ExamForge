export default function AttemptLoading() {
  return (
    <div className="min-h-screen" aria-busy="true" aria-label="Loading attempt">
      <header className="border-b border-white/8 bg-[var(--topbar-bg)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="space-y-2">
            <div className="h-4 w-44 animate-pulse rounded bg-white/8" />
            <div className="h-3 w-32 animate-pulse rounded bg-white/5" />
          </div>
          <div className="h-9 w-24 animate-pulse rounded-lg bg-white/6" />
        </div>
      </header>
      <main
        id="main-content"
        className="mx-auto grid max-w-6xl gap-4 px-4 py-5 sm:px-6 lg:grid-cols-[1fr_240px]"
      >
        <div className="card-surface h-80 animate-pulse rounded-xl bg-white/[0.02]" />
        <div className="card-surface h-64 animate-pulse rounded-xl bg-white/[0.02]" />
      </main>
    </div>
  );
}
