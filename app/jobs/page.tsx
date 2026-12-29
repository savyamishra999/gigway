import Link from "next/link"
import type { Metadata } from "next"
import { onboardingDb } from "@/lib/onboarding/server"
import { getViewer } from "@/lib/auth/server"
import { indiaStates, searchIndiaDistrict } from "@/lib/marketplace/india-location"
import JobCard from "@/components/jobs/JobSearchCard"

export const metadata: Metadata = { title: "Jobs | GigWay", alternates: { canonical: "https://www.gigway.in/jobs" } }

const districts = indiaStates.flatMap(({ state, districts }) => districts.map(district => ({ state, district })))

export default async function JobsPage({ searchParams }: {
  searchParams: Promise<{ mode?: string; city?: string; state?: string; district?: string; q?: string; type?: string; page?: string }>
}) {
  const params = await searchParams
  const mode = params.mode === "local" || params.mode === "online" ? params.mode : "all"
  const selectedLocation = params.city ?? (params.district && params.state ? params.district + ", " + params.state : "")
  const location = searchIndiaDistrict(selectedLocation)
  const keyword = typeof params.q === "string" ? params.q.trim().slice(0, 100) : ""
  const internship = params.type === "internship"
  const page = Math.max(1, Math.min(1000, Number.parseInt(params.page ?? "", 10) || 1))
  const size = 24
  const db = onboardingDb()
  const viewer = getViewer().catch(() => null)
  const matches = []
  const needle = keyword.toLowerCase()
  for (let offset = keyword ? 0 : (page - 1) * size; ; offset += 100) {
    let query = db.from("jobs").select("id,title,company_name,location,work_mode,target_district,created_at,salary_min,salary_max,listing_type,stipend_type,stipend_amount,duration_months,skills_required,openings,is_claimed,source_note")
      .eq("status", "active").eq("listing_type", internship ? "internship" : "job")
    if (mode !== "all") query = query.eq("work_mode", mode)
    if (location) query = query.eq("target_state", location.state).eq("target_district", location.district)
    const batch = keyword ? 100 : size + 1
    const { data, error } = await query.order("is_featured", { ascending: false }).order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + batch - 1)
    if (error) throw new Error("Job listings could not be loaded. Please try again.")
    matches.push(...data.filter(job => !needle || [job.title, job.company_name, ...(job.skills_required ?? [])].some(value => value?.toLowerCase().includes(needle))))
    if (!keyword || data.length < batch || matches.length > page * size) break
  }
  const start = keyword ? (page - 1) * size : 0
  const jobs = matches.slice(start, start + size)
  const ids = jobs.map(job => job.id)
  const [applied, activity] = await Promise.all([
    viewer.then(user => user && ids.length ? db.from("job_applications").select("job_id").eq("applicant_id", user.id).in("job_id", ids) : null),
    ids.length ? db.rpc("marketplace_job_apply_counts", { p_jobs: ids }) : null,
  ])
  const appliedIds = new Set(applied?.data?.map(row => row.job_id))
  const counts = new Map<string, number>((activity?.data ?? []).map((row: { job_id: string; applications: number }) => [row.job_id, Number(row.applications)]))
  const href = (overrides: Record<string, string>) => "/jobs?" + new URLSearchParams({ type: internship ? "internship" : "job", mode, city: selectedLocation, q: keyword, ...overrides })
  return <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900">
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{internship ? "Find an internship" : "Find your next job"}</h1>
        <Link className="font-semibold text-indigo-700" href={internship ? "/jobs/new?type=internship" : "/jobs/new"}>Post an opening</Link>
      </header>
      <nav aria-label="Opportunity type" className="flex gap-4 text-sm font-semibold text-indigo-700">
        <Link href={href({ type: "job" })} aria-current={!internship ? "page" : undefined}>Jobs</Link>
        <Link href={href({ type: "internship" })} aria-current={internship ? "page" : undefined}>Internships</Link>
        <Link href="/projects">Projects</Link>
      </nav>
      <form action="/jobs" className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="type" value={internship ? "internship" : "job"} />
        <fieldset aria-label="Work mode" className="flex gap-1 rounded-full border bg-white p-1">
          {([["all", "All"], ["local", "Local"], ["online", "Online / WFH"]] as const).map(([value, label]) =>
            <label key={value} className="cursor-pointer">
              <input className="peer sr-only" type="radio" name="mode" value={value} defaultChecked={mode === value} />
              <span className="block rounded-full px-3 py-2 text-sm peer-checked:bg-indigo-600 peer-checked:text-white peer-focus-visible:outline">{label}</span>
            </label>)}
        </fieldset>
        <input className="min-w-0 rounded-xl border bg-white px-3 py-2 text-sm" name="city" aria-label="City or district" placeholder="Any city / district" defaultValue={selectedLocation} list="job-districts" />
        <datalist id="job-districts"><option value="Noida / Gautam Buddha Nagar" />{districts.map(({ state, district }) => <option key={state + district} value={district + ", " + state} />)}</datalist>
        <input className="min-w-0 grow rounded-xl border bg-white px-3 py-2 text-sm" type="search" name="q" aria-label="Job keyword" placeholder="Title, skill or company" defaultValue={keyword} />
        <button className="min-h-10 rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white">Search</button>
      </form>
      {selectedLocation && !location && <p role="status" className="text-sm text-slate-600">Choose a district from the suggestions to filter by location.</p>}
      <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Employers never charge money for interviews or job offers. Report immediately if anyone asks for payment.</p>
      {jobs.length ? <div className="grid gap-3 sm:grid-cols-2">{jobs.map(job => <JobCard key={job.id} job={job} applied={appliedIds.has(job.id)} applicantCount={activity?.error ? undefined : counts.get(job.id) ?? 0} />)}</div> :
        <p className="rounded-xl border bg-white p-5 text-slate-600">No openings match these filters.</p>}
      <nav aria-label="Pages" className="flex gap-4 text-sm font-bold text-indigo-700">
        {page > 1 && <Link href={href({ page: String(page - 1) })}>Previous</Link>}
        {matches.length > start + size && <Link href={href({ page: String(page + 1) })}>Next</Link>}
      </nav>
    </div>
  </main>
}
