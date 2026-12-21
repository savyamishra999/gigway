import { Metadata } from "next"
import { redirect } from "next/navigation"
import Link from "next/link"
import { createClient } from "@/lib/supabase/server"
import { createClient as createServiceClient } from "@supabase/supabase-js"
import { Briefcase } from "lucide-react"
import AdminJobsClient from "@/components/admin/AdminJobsClient"

const adminDb = createServiceClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export const metadata: Metadata = { title: "Admin — Jobs — GigWay" }

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || "tellitorg1@gmail.com").split(",").map(e => e.trim())
const PAGE_SIZE = 20

type TypeFilter = "all" | "full_time" | "part_time" | "remote" | "internship" | "contract"
interface SearchParams { type?: string; page?: string; q?: string }

export default async function AdminJobsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !ADMIN_EMAILS.includes(user.email ?? "")) redirect("/")

  const params = await searchParams
  const type   = (params.type ?? "all") as TypeFilter
  const page   = Math.max(1, parseInt(params.page ?? "1"))
  const q      = params.q?.trim() ?? ""
  const offset = (page - 1) * PAGE_SIZE

  // FK is client_id, company column is company_name
  let query = adminDb
    .from("jobs")
    .select(
      `id, title, company_name, location, job_type, created_at,
       poster:client_id(full_name, email)`,
      { count: "exact" }
    )

  if (q)          query = query.or(`title.ilike.%${q}%,company_name.ilike.%${q}%`)
  if (type !== "all") query = query.eq("job_type", type)

  const { data: raw, count } = await query
    .order("created_at", { ascending: false })
    .range(offset, offset + PAGE_SIZE - 1)

  type JRow = {
    id: string; title: string; company_name: string | null; location: string | null
    job_type: string | null; created_at: string
    poster: { full_name: string | null; email: string | null } | { full_name: string | null; email: string | null }[] | null
  }

  const jobs = (raw as unknown as JRow[] ?? []).map(j => {
    const p = Array.isArray(j.poster) ? j.poster[0] : j.poster
    return { ...j, poster_name: p?.full_name ?? null, poster_email: p?.email ?? null }
  })

  const flagged = await adminDb.from("marketplace_flagged_jobs").select("job_id,reports")
    .order("latest_report", { ascending: false }).limit(25)
  const flaggedIds = (flagged.data ?? []).map(row => row.job_id)
  const flaggedJobs = flaggedIds.length
    ? await adminDb.from("jobs").select("id,title,status").in("id", flaggedIds)
    : { data: [] }

  const totalPages = Math.ceil((count ?? 0) / PAGE_SIZE)

  const TYPE_TABS: { key: TypeFilter; label: string }[] = [
    { key: "all",        label: "All" },
    { key: "full_time",  label: "Full-time" },
    { key: "part_time",  label: "Part-time" },
    { key: "remote",     label: "Remote" },
    { key: "internship", label: "Internship" },
    { key: "contract",   label: "Contract" },
  ]

  function tabUrl(t: TypeFilter) {
    const sp = new URLSearchParams()
    if (t !== "all") sp.set("type", t)
    if (q) sp.set("q", q)
    const s = sp.toString()
    return `/admin/jobs${s ? `?${s}` : ""}`
  }

  function pageUrl(p: number) {
    const sp = new URLSearchParams()
    if (type !== "all") sp.set("type", type)
    if (q) sp.set("q", q)
    if (p > 1) sp.set("page", String(p))
    const s = sp.toString()
    return `/admin/jobs${s ? `?${s}` : ""}`
  }

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-6xl mx-auto space-y-6">

        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#4F46E5]/10 flex items-center justify-center">
            <Briefcase className="h-5 w-5 text-indigo-700" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Jobs</h1>
            {Boolean(flaggedJobs.data?.length) && <section aria-label="Spam reports" className="mt-4 space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">
              <h2 className="font-bold">Reported listings</h2>
              {flaggedJobs.data?.map(job => <div key={job.id} className="flex flex-wrap gap-2">
                <strong>{job.title}</strong><span>{flagged.data?.find(row => row.job_id === job.id)?.reports} reports</span><span>{job.status}</span>
              </div>)}
            </section>}
            <p className="text-slate-600 text-xs mt-0.5">{(count ?? 0).toLocaleString()} total</p>
          </div>
        </div>

        <form method="GET" action="/admin/jobs" className="flex gap-3">
          {type !== "all" && <input type="hidden" name="type" value={type} />}
          <input name="q" defaultValue={q} placeholder="Search by title or company..."
            className="flex-1 bg-white border border-slate-200 text-slate-900 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#4F46E5] placeholder:text-slate-600" />
          <button type="submit"
            className="px-5 py-2.5 bg-[#4F46E5] text-white text-sm font-semibold rounded-xl hover:bg-[#4338CA] transition-colors">
            Search
          </button>
          {q && (
            <Link href={tabUrl(type)}
              className="px-4 py-2.5 border border-slate-200 text-slate-600 text-sm rounded-xl hover:text-white hover:border-[#334155] transition-colors">
              Clear
            </Link>
          )}
        </form>

        <div className="flex gap-2 flex-wrap">
          {TYPE_TABS.map(t => (
            <Link key={t.key} href={tabUrl(t.key)}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                type === t.key
                  ? "bg-[#4F46E5] text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:text-white hover:border-[#334155]"
              }`}>
              {t.label}
            </Link>
          ))}
        </div>

        <AdminJobsClient initial={jobs} />

        {totalPages > 1 && (
          <div className="flex items-center justify-between">
            <p className="text-slate-600 text-xs">Page {page} of {totalPages}</p>
            <div className="flex gap-2">
              {page > 1 && (
                <Link href={pageUrl(page - 1)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 text-sm rounded-xl hover:text-white hover:border-[#334155] transition-colors">
                  Previous
                </Link>
              )}
              {page < totalPages && (
                <Link href={pageUrl(page + 1)}
                  className="px-4 py-2 bg-[#4F46E5] text-white text-sm font-semibold rounded-xl hover:bg-[#4338CA] transition-colors">
                  Next
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
