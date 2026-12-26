export default function LoadingDashboard() {
  return <section aria-label="Loading dashboard" aria-busy="true" className="min-h-screen bg-slate-50 px-3 pb-24 pt-4 text-slate-900 sm:px-6">
    <div className="mx-auto max-w-5xl space-y-4">
      <p role="status" className="text-base font-semibold">Opening your dashboard...</p>
      <div aria-hidden="true" className="h-24 rounded-2xl border border-slate-200 bg-white" />
      <div aria-hidden="true" className="h-24 rounded-2xl bg-indigo-100" />
    </div>
  </section>
}
