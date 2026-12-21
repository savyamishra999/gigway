import Link from "next/link"
import { notFound } from "next/navigation"
import { adminViewer } from "@/lib/admin/access"
import { suggestListingCategory } from "@/lib/marketplace/listing-category"
import { onboardingDb } from "@/lib/onboarding/server"
import WalletForm from "@/components/marketplace/WalletForm"

export default async function AdminCategories() {
  if (!await adminViewer()) notFound()
  const db = onboardingDb()
  const { data: pricing } = await db.from("marketplace_pricing").select("*").eq("singleton", true).maybeSingle()
  const groups = await Promise.all((["jobs", "gigs"] as const).map(async table => {
    const { data, error } = await db.from(table).select("id,title,category").eq("status", "active").order("title").limit(200)
    const suggestions = (data ?? []).flatMap(row => {
      const suggestion = suggestListingCategory(row.title, table)
      return suggestion && suggestion.category !== row.category?.toLowerCase() ? [{ ...row, suggestion }] : []
    })
    return { table, error, suggestions }
  }))
  return <section className="mx-auto max-w-5xl space-y-5 p-4 text-slate-900 sm:p-6">
    <h1 className="text-xl font-bold">Category keyword tagger</h1>
    <p className="text-sm text-slate-600">Review keyword matches such as Proofreader → Writing and Full Stack → Tech before changing a listing.</p>
    {pricing && <WalletForm endpoint="/api/admin/marketplace-pricing" label="Save pricing for new transactions">
      <h2 className="font-bold">Platform Pricing</h2>
      {([
        ["commission_bps", "Service commission (%)", 0, 50],
        ["withdrawal_min_paise", "Minimum withdrawal (INR)", 200, 100000],
        ["credits_10_paise", "10 credits (INR)", 1, 10000],
        ["credits_35_paise", "35 credits (INR)", 1, 10000],
        ["credits_100_paise", "100 credits (INR)", 1, 10000],
      ] as const).map(([key, label, min, max]) => <label key={key} className="block text-sm font-semibold">
        {label}<input name={key} type="number" min={min} max={max} step="0.01" required defaultValue={Number(pricing[key]) / 100}
          className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2" />
      </label>)}
    </WalletForm>}
    <div className="grid gap-5 lg:grid-cols-2">
      {groups.map(({ table, error, suggestions }) => <section key={table} className="min-w-0 space-y-3">
        <h2 className="text-lg font-bold">{table === "jobs" ? "Jobs" : "Services"}</h2>
        {error ? <p role="alert">Could not load suggestions.</p> : !suggestions.length ? <p>No category changes suggested.</p> : suggestions.map(row => <article key={row.id} className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm break-words">
          <Link href={`/${table}/${row.id}`} className="font-semibold text-indigo-700 underline">{row.title}</Link>
          <p>{row.category || "Uncategorized"} → {row.suggestion.label}</p>
          <WalletForm endpoint="/api/admin/categories" label="Apply category">
            <input type="hidden" name="table" value={table} />
            <input type="hidden" name="id" value={row.id} />
            <input type="hidden" name="title" value={row.title} />
            <input type="hidden" name="category" value={row.category ?? ""} />
          </WalletForm>
        </article>)}
      </section>)}
    </div>
  </section>
}
