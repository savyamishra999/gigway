import { redirect } from "next/navigation"
import Link from "next/link"
import { adminViewer } from "@/lib/admin/access"
import { onboardingDb } from "@/lib/onboarding/server"
import { indiaLocation } from "@/lib/marketplace/india-location"
import IndiaLocationSelect from "@/components/marketplace/IndiaLocationSelect"

async function publish(form: FormData) {
  "use server"
  if (!await adminViewer()) redirect("/login")
  const title = String(form.get("title") ?? "").trim()
  const company = String(form.get("company") ?? "").trim()
  const description = String(form.get("description") ?? "").trim()
  const openings = Number(form.get("openings") || 1)
  const salary = Number(form.get("salary")) || null
  const remote = form.get("work_mode") === "online"
  const location = indiaLocation(form.get("state"), form.get("district"))
  const phonePattern = /(?:\d[\s().-]*){10,}/
  if (!title || !company || !description || [title, company, description].some(text => phonePattern.test(text)) ||
    (!location && !remote) || !Number.isInteger(openings) || openings < 1 || openings > 10000) redirect("/admin/jobs/public?status=invalid")
  const { error } = await onboardingDb().from("jobs").insert({
    title, company_name: company, description, category: "Other", listing_type: "job", job_type: remote ? "remote" : "full-time",
    status: "active", work_mode: remote ? "online" : "local", target_state: location?.state, target_district: location?.district,
    target_city: location?.district, location: location?.district, salary_min: salary, openings, is_claimed: false,
    source_note: "Shared from a public hiring post — claim or remove anytime",
  })
  redirect("/admin/jobs/public?status=" + (error ? "failed" : "published"))
}
async function review(form: FormData) {
  "use server"
  if (!await adminViewer()) redirect("/login")
  const job = String(form.get("job")), requester = String(form.get("requester"))
  const db = onboardingDb()
  const decision = form.get("decision")
  const result = decision === "approve" ? await db.rpc("marketplace_approve_job_claim", { p_job: job, p_requester: requester })
    : await db.from("marketplace_job_claims").update({ status: "rejected" }).eq("status", "pending").eq("job_id", job).eq("requester_id", requester).select("job_id").maybeSingle()
  redirect("/admin/jobs/public?status=" + (result.error || !result.data ? "failed" : "reviewed"))
}
async function remove(form: FormData) {
  "use server"
  if (!await adminViewer()) redirect("/login")
  const result = await onboardingDb().from("jobs").update({ status: "closed" }).eq("id", String(form.get("job"))).eq("is_claimed", false).select("id").maybeSingle()
  redirect("/admin/jobs/public?status=" + (result.error || !result.data ? "failed" : "removed"))
}

export default async function PublicJobsAdmin({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  if (!await adminViewer()) redirect("/login")
  const db = onboardingDb()
  const [{ data: jobs, error: jobError }, { data: claims, error: claimError }, { status }] = await Promise.all([
    db.from("jobs").select("id,title,company_name").eq("is_claimed", false).eq("status", "active").order("created_at", { ascending: false }).limit(100),
    db.from("marketplace_job_claims").select("job_id,requester_id,proof,jobs(title),profiles(email)").eq("status", "pending").order("created_at").limit(100),
    searchParams,
  ])
  const field = "w-full rounded-lg border bg-white p-2 text-slate-900"
  return <main className="mx-auto max-w-3xl space-y-6 p-5 text-slate-900">
    <h1 className="text-xl font-bold">Public job listings</h1>
    {status && <p role="status">{status === "failed" || status === "invalid" ? "Could not save the update. Check the details and try again." : "Update saved."}</p>}
    <form action={publish} className="space-y-3 rounded-xl border bg-white p-4">
      <h2 className="font-bold">Publish a public opening</h2>
      <input className={field} name="title" placeholder="Role title" aria-label="Role title" maxLength={120} required />
      <input className={field} name="company" placeholder="Company or shop name" aria-label="Company or shop name" maxLength={120} required />
      <textarea className={field} name="description" placeholder="Public description. Omit personal phone numbers." aria-label="Public description" maxLength={5000} required />
      <label className="block">Work mode<select className={field} name="work_mode"><option value="local">Local</option><option value="online">Online / WFH</option></select></label>
      <IndiaLocationSelect required={false} />
      <label className="block">Salary (₹)<input className={field} name="salary" type="number" min={0} /></label>
      <label className="block">Openings<input className={field} name="openings" type="number" min={1} max={10000} defaultValue={1} /></label>
      <button className="rounded-lg bg-indigo-600 px-4 py-2 font-bold text-white">Publish listing</button>
    </form>
    <section className="space-y-2"><h2 className="font-bold">Claim requests</h2>
      {claimError ? <p role="alert">Claim requests are unavailable.</p> : !claims?.length && <p>No pending claims.</p>}
      {claims?.map(claim => <form key={claim.job_id + claim.requester_id} action={review} className="space-y-2 rounded-xl border bg-white p-4">
        <input type="hidden" name="job" value={claim.job_id} /><input type="hidden" name="requester" value={claim.requester_id} />
        <Link className="font-bold text-indigo-700" href={"/jobs/" + claim.job_id}>{(Array.isArray(claim.jobs) ? claim.jobs[0] : claim.jobs)?.title ?? "Job"}</Link>
        <p>{(Array.isArray(claim.profiles) ? claim.profiles[0] : claim.profiles)?.email ?? "Account email unavailable"}</p>
        <p className="whitespace-pre-wrap break-words text-sm">{claim.proof}</p>
        <button name="decision" value="approve" className="mr-3 rounded-lg bg-indigo-600 px-3 py-2 text-white">Approve ownership</button>
        <button name="decision" value="reject" className="rounded-lg border px-3 py-2">Reject</button>
      </form>)}
    </section>
    <section className="space-y-2"><h2 className="font-bold">Unclaimed openings</h2>
      {jobError && <p role="alert">Listings are unavailable.</p>}
      {jobs?.map(job => <form key={job.id} action={remove} className="flex items-center justify-between gap-2 rounded-xl border bg-white p-4">
        <input type="hidden" name="job" value={job.id} /><Link href={"/jobs/" + job.id}>{job.title} · {job.company_name}</Link>
        <button className="rounded-lg border px-3 py-2 text-red-700">Unpublish</button>
      </form>)}
    </section>
  </main>
}
