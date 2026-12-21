import Link from "next/link"
import { onboardingDb } from "@/lib/onboarding/server"
import type { ListingFilter } from "@/lib/marketplace/filter"
import { rupees, surface } from "./WorkspaceUI"

export default async function FreelancerLeads({ owner, filter, skills }: {
  owner: string
  filter: ListingFilter
  skills: string[]
}) {
  const db = onboardingDb()
  const words = new Set(skills.map(skill => skill.toLowerCase()))
  let query = db.from("projects").select("id,title,category,budget,skills_required,project_owner:profiles!projects_client_id_fkey!inner(id,home_state,home_district)")
    .eq("status", "open").neq("client_id", owner)
  if (filter.mode === "local") {
    query = query.eq("project_owner.home_state", filter.location?.state ?? "")
      .eq("project_owner.home_district", filter.location?.district ?? "")
  }
  const { data, error } = await query.order("created_at", { ascending: false }).limit(40)
  const projects = (data ?? []).map(project => ({
    ...project, matches: (project.skills_required ?? []).filter((skill: string) => words.has(skill.toLowerCase())).length,
  })).sort((a, b) => b.matches - a.matches).slice(0, 12)
  return <section className="space-y-3">
    <h2 className="text-xl font-bold">Recommended project leads</h2>
    {error ? <p role="alert">Project leads could not be loaded.</p> : !projects.length ? <p>No open projects match this view yet.</p> :
      <div className="grid gap-3 sm:grid-cols-2">{projects.map(project => <article key={project.id} className={surface}>
        <Link href={"/projects/" + project.id} className="font-bold text-indigo-700 underline">{project.title}</Link>
        <p className="mt-1 text-sm">{project.category || "Custom project"} · {rupees(Number(project.budget))}</p>
        {project.matches > 0 && <p className="mt-1 text-sm text-slate-600">{project.matches} matching skills</p>}
      </article>)}</div>}
  </section>
}
