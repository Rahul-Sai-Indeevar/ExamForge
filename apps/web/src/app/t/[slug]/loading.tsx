export default function TakePageLoading() {
  return (
    <div
      className="mx-auto max-w-3xl space-y-4 px-5 py-12"
      aria-busy="true"
      aria-label="Loading test"
    >
      <div className="h-4 w-28 animate-pulse rounded bg-white/6" />
      <div className="h-9 w-3/4 animate-pulse rounded bg-white/8" />
      <div className="h-4 w-1/2 animate-pulse rounded bg-white/5" />
      <div className="card-surface mt-6 h-56 animate-pulse rounded-xl bg-white/[0.02]" />
    </div>
  );
}
