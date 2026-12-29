import { Metadata } from "next"
import { redirect } from "next/navigation"
import Link from "next/link"
import { createClient } from "@/lib/supabase/server"
import { createClient as createServiceClient } from "@supabase/supabase-js"
import { Users } from "lucide-react"
import AdminUsersClient from "@/components/admin/AdminUsersClient"
import IndiaLocationSelect from "@/components/marketplace/IndiaLocationSelect"
import UserCsvExport from "@/components/admin/UserCsvExport"
import { isRole, roles } from "@/lib/onboarding/roles"

export const metadata: Metadata = {
  title: "Admin — Users — GigWay",
  description: "Manage GigWay users",
}

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || "tellitorg1@gmail.com").split(",").map(e => e.trim())
const PAGE_SIZE = 20

type Filter = "all" | "boosted" | "verified" | "new" | "freelancer" | "job_seeker" | "individual" | "company"
const roleFilters: Partial<Record<Filter, string>> = {
  freelancer: "unlocked_roles.cs.{freelancer},and(user_roles.cs.{find_work},find_work_type.in.(freelancer,both))",
  job_seeker: "unlocked_roles.cs.{job_seeker},and(user_roles.cs.{find_work},find_work_type.in.(job_seeker,both))",
  individual: "and(unlocked_roles.cs.{employer},role_metadata->employer->>entity.eq.Individual),and(user_roles.cs.{hire_talent},hire_talent_type.eq.individual)",
  company: 'and(unlocked_roles.cs.{employer},role_metadata->employer->>entity.in.(Company,"Organization / Team")),and(user_roles.cs.{hire_talent},hire_talent_type.eq.company)',
}
interface SearchParams { filter?: string; page?: string; q?: string; city?: string; state?: string; district?: string; role?: string }

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !ADMIN_EMAILS.includes(user.email ?? "")) redirect("/")

  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key) throw new Error("Admin user access is unavailable. Server configuration is required.")
  const db = createServiceClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key)

  const params = await searchParams
  const filter = (params.filter ?? "all") as Filter
  const page   = Math.max(1, parseInt(params.page ?? "1", 10) || 1)
  const q      = typeof params.q === "string" ? params.q.trim().replace(/[,()"\\*%]/g, " ").slice(0, 100) : ""
  const city   = typeof params.city === "string" ? params.city.trim().slice(0, 100) : ""
  const state = typeof params.state === "string" ? params.state.slice(0, 100) : ""
  const district = state && typeof params.district === "string" ? params.district.slice(0, 100) : ""
  const role   = isRole(params.role) ? params.role : ""
  const offset = (page - 1) * PAGE_SIZE

  let query = db
    .from("profiles")
    .select(
      "id,full_name,email,phone,mobile_number,city,active_role,unlocked_roles,employer_entity:role_metadata->employer->>entity,created_at,is_boosted,is_verified,verification_status,boost_expires_at,subscription_tier,user_roles,find_work_type,hire_talent_type,plan,plan_expires_at",
      { count: "exact" }
    )

  if (q) query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%,mobile_number.ilike.%${q}%`)
  if (city) query = query.eq("city", city)
  if (state) query = query.eq("home_state", state)
  if (district) query = query.eq("home_district", district)
  if (role) query = query.eq("active_role", role)

  if (filter === "boosted")      query = query.eq("is_boosted", true).gt("boost_expires_at", new Date().toISOString())
  else if (filter === "verified") query = query.eq("is_verified", true)
  else if (filter === "new") {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
    query = query.gt("created_at", sevenDaysAgo)
  }
  else if (Object.prototype.hasOwnProperty.call(roleFilters, filter)) {
    const roleFilter = roleFilters[filter]
    if (roleFilter) query = query.or(roleFilter)
  }

  const { data: users, count, error } = await query
    .order("created_at", { ascending: false })
    .range(offset, offset + PAGE_SIZE - 1)

  if (error) throw new Error("Admin users could not be loaded. Please try again.")
  const usersWithEmail = await Promise.all((users ?? []).map(async profile => {
    if (profile.email?.trim()) return profile
    const { data } = await db.auth.admin.getUserById(profile.id)
    return { ...profile, email: data?.user?.email ?? null }
  }))
  const totalPages = Math.ceil((count ?? 0) / PAGE_SIZE)

  const TABS: { key: Filter; label: string; group?: string }[] = [
    { key: "all",       label: "All" },
    { key: "boosted",   label: "Boosted" },
    { key: "verified",  label: "Verified" },
    { key: "new",       label: "New (7d)" },
    { key: "freelancer", label: "Freelancer",  group: "role" },
    { key: "job_seeker", label: "Job Seeker",  group: "role" },
    { key: "individual", label: "Individual",  group: "role" },
    { key: "company",    label: "Company",     group: "role" },
  ]

  function pageUrl(p: number) {
    const sp = new URLSearchParams()
    if (filter !== "all") sp.set("filter", filter)
    if (q) sp.set("q", q)
    if (city) sp.set("city", city)
    if (state) sp.set("state", state)
    if (district) sp.set("district", district)
    if (role) sp.set("role", role)
    if (p > 1) sp.set("page", String(p))
    const s = sp.toString()
    return `/admin/users${s ? `?${s}` : ""}`
  }

  function filterUrl(f: Filter) {
    const sp = new URLSearchParams()
    if (f !== "all") sp.set("filter", f)
    if (q) sp.set("q", q)
    if (city) sp.set("city", city)
    if (state) sp.set("state", state)
    if (district) sp.set("district", district)
    if (role && !roleFilters[f]) sp.set("role", role)
    const s = sp.toString()
    return `/admin/users${s ? `?${s}` : ""}`
  }

  const statusTabs = TABS.filter(t => !t.group)
  const roleTabs   = TABS.filter(t => t.group === "role")

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-6xl mx-auto space-y-6">

        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#4F46E5]/10 flex items-center justify-center">
            <Users className="h-5 w-5 text-indigo-700" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Users</h1>
            <p className="text-slate-600 text-xs mt-0.5">{(count ?? 0).toLocaleString()} total</p>
          </div>
        </div>

        <UserCsvExport city={city} role={role} state={state} district={district} />
        <form method="GET" action="/admin/users" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_auto_auto]">
          {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
          <input
            name="q"
            aria-label="Search users"
            defaultValue={q}
            placeholder="Search by name, email or phone…"
            className="flex-1 bg-white border border-slate-200 text-slate-900 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#4F46E5] placeholder:text-slate-600"
          />
          <IndiaLocationSelect initial={{ state, district }} required={false} className="sm:col-span-2" />
          <input name="city" defaultValue={city} maxLength={100} placeholder="City" aria-label="City" className="min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900" />
          <select name="role" defaultValue={role} aria-label="Active role" className="min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900">
            <option value="">All active roles</option>
            {Object.entries(roles).map(([key, item]) => <option key={key} value={key}>{item.title}</option>)}
          </select>
          <button type="submit"
            className="px-5 py-2.5 bg-[#4F46E5] text-white text-sm font-semibold rounded-xl hover:bg-[#4338CA] transition-colors">
            Search
          </button>
          {(q || city || role || state || district) && (
            <Link href={filter === "all" ? "/admin/users" : "/admin/users?filter=" + filter}
              className="px-4 py-2.5 border border-slate-200 text-slate-600 text-sm rounded-xl hover:text-white hover:border-[#334155] transition-colors">
              Clear
            </Link>
          )}
        </form>

        {/* Status filters */}
        <div className="space-y-2">
          <p className="text-slate-600 text-xs uppercase tracking-wider font-semibold">Filter by status</p>
          <div className="flex gap-2 flex-wrap">
            {statusTabs.map(tab => (
              <Link key={tab.key} href={filterUrl(tab.key)}
                className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                  filter === tab.key
                    ? "bg-[#4F46E5] text-white"
                    : "bg-white border border-slate-200 text-slate-600 hover:text-white hover:border-[#334155]"
                }`}>
                {tab.label}
              </Link>
            ))}
          </div>
        </div>

        {/* Role type filters */}
        <div className="space-y-2">
          <p className="text-slate-600 text-xs uppercase tracking-wider font-semibold">Filter by role type</p>
          <div className="flex gap-2 flex-wrap">
            {roleTabs.map(tab => {
              const colors: Record<string, string> = {
                freelancer: "bg-[#6366F1] text-white",
                job_seeker: "bg-[#378ADD] text-white",
                individual: "bg-[#F59E0B] text-black",
                company:    "bg-[#F97316] text-black",
              }
              return (
                <Link key={tab.key} href={filterUrl(tab.key)}
                  className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                    filter === tab.key
                      ? (colors[tab.key] ?? "bg-[#4F46E5] text-white")
                      : "bg-white border border-slate-200 text-slate-600 hover:text-white hover:border-[#334155]"
                  }`}>
                  {tab.label}
                </Link>
              )
            })}
          </div>
        </div>

        <AdminUsersClient key={pageUrl(page)} initial={usersWithEmail} />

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
