import Link from "next/link"
import type { Metadata } from "next"
import { onboardingDb } from "@/lib/onboarding/server"
import { getViewer } from "@/lib/auth/server"
import { indiaStates, legacyIndiaLocation } from "@/lib/marketplace/india-location"
import ContentTimestamp from "@/components/ui/ContentTimestamp"

export const metadata: Metadata = { title: "Browse Projects | GigWay", alternates: { canonical: "https://www.gigway.in/projects" } }
const districts = indiaStates.flatMap(({ state, districts }) => districts.map(district => ({ state, district })))

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ mode?: string; city?: string; q?: string; page?: string }> }) {
  const params = await searchParams
  const mode = params.mode === "local" || params.mode === "online" ? params.mode : "all"
  const city = typeof params.city === "string" ? params.city.slice(0, 180) : ""
  const location = districts.find(entry => entry.district + ", " + entry.state === city) ?? legacyIndiaLocation(city)
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : ""
  const page = Math.max(1, Math.min(1000, Number.parseInt(params.page ?? "", 10) || 1))
  const size = 24
  const db = onboardingDb()
  const viewer = getViewer().catch(() => null)
  const matches = []
  for (let offset = q ? 0 : (page - 1) * size; ; offset += 100) {
    let query = db.from("projects").select("id,title,poster_name,target_district,work_mode,budget,project_type,created_at,skills_required,proposals(count)")
      .eq("status", "open")
    if (mode !== "all") query = query.eq("work_mode", mode)
    if (location) query = query.eq("target_state", location.state).eq("target_district", location.district)
    const batch = q ? 100 : size + 1
    const { data, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + batch - 1)
    if (error) throw new Error("Project listings could not be loaded.")
    matches.push(...data.filter(item => !q || [item.title, item.poster_name, ...(item.skills_required ?? [])].some(value => value?.toLowerCase().includes(q.toLowerCase()))))
    if (!q || data.length < batch || matches.length > page * size) break
  }
  const start = q ? (page - 1) * size : 0
  const projects = matches.slice(start, start + size)
  const user = await viewer
  const applied = user && projects.length ? await db.from("proposals").select("project_id").eq("freelancer_id", user.id).in("project_id", projects.map(project => project.id)) : null
  const appliedIds = new Set(applied?.data?.map(row => row.project_id))
  const pageUrl = (number: number) => "/projects?" + new URLSearchParams({ mode, city, q, page: String(number) })
  return <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900">
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Find freelance projects</h1>
        <Link href="/projects/new" className="font-semibold text-indigo-700">Post a project</Link>
      </header>
      <Link href="/jobs" className="text-sm font-semibold text-indigo-700">Browse jobs and internships</Link>
      <form action="/projects" className="flex flex-wrap items-center gap-2">
        <fieldset aria-label="Work mode" className="flex gap-1 rounded-full border bg-white p-1">
          {([["all", "All"], ["local", "Local"], ["online", "Online / WFH"]] as const).map(([value, label]) =>
            <label key={value} className="cursor-pointer"><input className="peer sr-only" type="radio" name="mode" value={value} defaultChecked={mode === value} />
              <span className="block rounded-full px-3 py-2 text-sm peer-checked:bg-indigo-600 peer-checked:text-white peer-focus-visible:outline">{label}</span></label>)}
        </fieldset>
        <input name="city" aria-label="City or district" placeholder="Any city / district" defaultValue={city} list="project-districts" className="min-w-0 rounded-xl border bg-white px-3 py-2 text-sm" />
        <datalist id="project-districts">{districts.map(({ district, state }) => <option key={district + state} value={district + ", " + state} />)}</datalist>
        <input type="search" name="q" aria-label="Project keyword" placeholder="Title, skill or client" defaultValue={q} className="min-w-0 grow rounded-xl border bg-white px-3 py-2 text-sm" />
        <button className="min-h-10 rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white">Search</button>
      </form>
      {city && !location && <p role="status" className="text-sm text-slate-600">Choose a district from the suggestions to filter by location.</p>}
      {projects.length ? <div className="grid gap-3 sm:grid-cols-2">{projects.map(project => {
        const details = "/projects/" + project.id
        const count = project.proposals[0]?.count
        return <article key={project.id} className="relative flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <Link href={details} className="absolute inset-0 rounded-2xl" aria-label={"View " + project.title} />
          <div className="grow"><h2 className="font-bold">{project.title}</h2><p className="text-sm">{project.poster_name || "Client"}</p>
            <p className="mt-2 text-sm text-slate-600">{project.work_mode === "online" ? "Online / WFH" : project.target_district ?? "Location on request"}</p>
            <p className="mt-1 text-sm font-semibold text-emerald-800">{project.budget == null ? "Budget on request" : "₹" + Number(project.budget).toLocaleString("en-IN") + (project.project_type === "hourly" ? " / hr" : "")}</p></div>
          <div className="flex flex-wrap gap-2 text-xs text-slate-600"><ContentTimestamp createdAt={project.created_at} />
            {count != null && <span>{count < 5 ? "Be among the first 5 to apply" : count + " applied"}</span>}</div>
          {appliedIds.has(project.id) ? <span className="rounded-xl bg-emerald-50 p-2.5 text-center text-sm font-semibold text-emerald-800">Applied</span> :
            <Link href={details + "?apply=1#apply"} className="relative rounded-xl bg-indigo-600 p-2.5 text-center text-sm font-bold text-white">Apply</Link>}
        </article>
      })}</div> : <p className="rounded-xl border bg-white p-5 text-slate-600">No projects match these filters.</p>}
      <nav aria-label="Pages" className="flex gap-4 text-sm font-bold text-indigo-700">
        {page > 1 && <Link href={pageUrl(page - 1)}>Previous</Link>}
        {matches.length > start + size && <Link href={pageUrl(page + 1)}>Next</Link>}
      </nav>
    </div>
  </main>
}
