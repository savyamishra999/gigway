import Link from "next/link"
import { redirect } from "next/navigation"
import { applicationViewer } from "@/lib/marketplace/applications"
import { ApplicantContact, MarkApplicantsViewed } from "@/components/marketplace/ApplicantContact"
import PurchaseButton from "@/components/marketplace/PurchaseButton"

export default async function HiringDashboard({ searchParams }: { searchParams: Promise<{ job?: string; page?: string }> }) {
  const viewer = await applicationViewer()
  if (!viewer) redirect("/login?next=%2Fdashboard%2Fhiring")
  const { data: jobs, error } = await viewer.db.from("jobs").select("id,title").eq("client_id", viewer.user.id).eq("is_claimed", true).order("created_at", { ascending: false }).limit(100)
  if (error) throw new Error("Jobs could not be loaded.")
  const params = await searchParams
  const selected = jobs.find(job => job.id === params.job) ?? jobs[0]
  const page = Math.max(1, Math.min(1000, Number.parseInt(params.page ?? "", 10) || 1))
  const size = 30
  const applications = selected ? await viewer.db.from("job_applications")
    .select("id,job_id,viewed_at,contact_share,audio_intro_url,profiles:applicant_id(full_name,home_district,city,experience_years),marketplace_smart_applications(card)")
    .eq("job_id", selected.id).order("created_at", { ascending: false }).order("id", { ascending: false })
    .range((page - 1) * size, page * size) : null
  const checkout = process.env.MARKETPLACE_PAYMENTS_MODE === "live"
  return <main className="mx-auto max-w-4xl space-y-4 px-4 py-7 text-slate-900">
    <h1 className="text-xl font-bold">Jobs and applicants</h1>
    <Link className="text-sm font-semibold text-indigo-700" href="/jobs/new">Post an opening</Link>
    {!jobs.length && <p>Post or claim an opening to view its applicants here.</p>}
    {jobs.length > 0 && <section className="space-y-2 rounded-xl border bg-white p-4">
      <h2 className="font-bold">Contact unlocks</h2><p className="text-sm">Your first three applicant phone unlocks are free. Applicants must opt in.</p>
      <PurchaseButton product="credits_10" enabled={checkout} />
    </section>}
    {jobs.length > 1 && <nav aria-label="Your openings" className="flex flex-wrap gap-2">
      {jobs.map(job => <Link key={job.id} aria-current={job.id === selected?.id ? "page" : undefined}
        className="rounded-lg border bg-white px-3 py-2 text-sm font-semibold text-indigo-700" href={"/dashboard/hiring?job=" + job.id}>{job.title}</Link>)}
    </nav>}
    {applications?.error && <p role="alert">Applicants could not be loaded.</p>}
    {selected && [selected].map(job => {
      const entries = applications?.data?.slice(0, size) ?? []
      return <section key={job.id} className="space-y-3 rounded-xl border bg-white p-4">
        <Link className="font-bold text-indigo-700" href={"/jobs/" + job.id}>{job.title}</Link>
        <MarkApplicantsViewed kind="job" listing={job.id} ids={entries.filter(row => !row.viewed_at).map(row => row.id)} />
        {!entries.length && <p className="text-sm">No applications yet.</p>}
        {entries.map(entry => {
          const person = Array.isArray(entry.profiles) ? entry.profiles[0] : entry.profiles
          const snapshot = Array.isArray(entry.marketplace_smart_applications) ? entry.marketplace_smart_applications[0] : entry.marketplace_smart_applications
          const experience = snapshot?.card?.experience ?? person?.experience_years
          return <article key={entry.id} className="space-y-2 rounded-lg border border-slate-200 p-3">
            <h3 className="font-semibold">{person?.full_name?.trim().split(/\s+/)[0] || "Applicant"}</h3>
            <p className="text-sm">{person?.home_district || person?.city || "District unavailable"}</p>
            {experience != null && <p className="text-sm">{typeof experience === "number" ? experience + " years of experience" : experience}</p>}
            {entry.audio_intro_url && <audio controls preload="none" className="max-w-full" src={"/api/marketplace/application-file/" + entry.id + "?kind=audio"} />}
            {entry.contact_share ? <ApplicantContact id={entry.id} /> : <p className="text-xs text-slate-600">Phone sharing is off for this application.</p>}
          </article>
        })}
        <nav aria-label="Applicant pages" className="flex gap-3 text-sm font-semibold text-indigo-700">
          {page > 1 && <Link href={"/dashboard/hiring?job=" + job.id + "&page=" + (page - 1)}>Previous</Link>}
          {(applications?.data?.length ?? 0) > size && <Link href={"/dashboard/hiring?job=" + job.id + "&page=" + (page + 1)}>Next</Link>}
        </nav>
      </section>
    })}
  </main>
}
