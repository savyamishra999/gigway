import Link from "next/link"
import { redirect } from "next/navigation"
import { adminViewer } from "@/lib/admin/access"
import { onboardingDb } from "@/lib/onboarding/server"

const metrics = [
  { key: "gross_paise", label: "Total Gross Volume", description: "Captured live marketplace payments, excluding reversed payments.", href: "/admin/deals" },
  { key: "commission_paise", label: "GigWay Net Commission Earned", description: "Service and hiring commission after reversals, before gateway fees and taxes.", href: "/admin/deals" },
  { key: "pending_paise", label: "Pending QR Payouts", description: "Withdrawal requests awaiting manual payment.", href: "/admin/payouts" },
  { key: "hold_paise", label: "Funds Currently On Hold", description: "Wallet credits awaiting delivery approval or hiring release.", href: "/admin/payouts" },
] as const

const shortcuts = [
  ["/admin/deals", "Review deals & disputes"],
  ["/admin/users", "Manage users"],
  ["/admin/activation", "View first actions and drop-off"],
  ["/admin/utility-verifications", "Review badge applications"],
  ["/admin/jobs", "Manage jobs"],
  ["/admin/jobs/public", "Publish public jobs and review claims"],
  ["/admin/gigs", "Manage services"],
  ["/admin/categories", "Review category suggestions"],
]

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })

export default async function AdminPage() {
  if (!await adminViewer()) redirect("/")
  const db = onboardingDb()
  const entities = [["profiles", "Profiles"], ["gigs", "Services"], ["jobs", "Jobs & internships"], ["projects", "Projects"]] as const
  const [{ data, error }, ...counts] = await Promise.all([
    db.rpc("marketplace_admin_overview"),
    ...entities.map(([table]) => db.from(table).select("id", { count: "exact", head: true })),
  ])
  return <section className="mx-auto max-w-6xl space-y-6 px-4 py-6 text-slate-900 sm:px-6">
    <h1 className="text-xl font-bold">Overview</h1>
    {error && <p role="alert" className="text-sm text-amber-800">Marketplace totals could not be loaded.</p>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map(metric => <Link href={metric.href} key={metric.key} className="min-w-0 space-y-2 rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-400">
        <h2 className="text-sm font-semibold text-slate-700">{metric.label}</h2>
        <p className="break-words text-xl font-extrabold text-slate-900">{error || data?.[metric.key] == null ? "Unavailable" : inr.format(Number(data[metric.key]) / 100)}</p>
        <p className="text-xs leading-5 text-slate-600">{metric.description}</p>
      </Link>)}
    </div>
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {entities.map(([table, label], index) => <div key={table} className="rounded-xl border border-slate-200 bg-white p-4">
        <dt className="text-sm text-slate-600">{label}</dt>
        <dd className="font-bold">{counts[index].count?.toLocaleString("en-IN") ?? "Unavailable"}</dd>
      </div>)}
    </dl>
    <section className="space-y-3">
      <h2 className="text-lg font-bold">Manage marketplace</h2>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {shortcuts.map(([href, label]) => <Link href={href} key={href} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-indigo-700 hover:border-indigo-400">{label}</Link>)}
      </div>
    </section>
  </section>
}
