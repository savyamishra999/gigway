import { notFound, redirect } from "next/navigation"
import Link from "next/link"
import { applicationViewer, uuid } from "@/lib/marketplace/applications"
import { onboardingDb } from "@/lib/onboarding/server"
import { loginHref } from "@/lib/auth/return-to"

async function submit(form: FormData) {
  "use server"
  const job = form.get("job"), proof = String(form.get("proof") ?? "").trim()
  if (!uuid(job)) notFound()
  const next = "/jobs/claim?job=" + job
  const viewer = await applicationViewer()
  if (!viewer) redirect(loginHref(next))
  if (proof.length < 10 || proof.length > 1000) redirect(next + "&status=invalid")
  const listing = await viewer.db.from("jobs").select("id").eq("id", job).eq("status", "active").eq("is_claimed", false).maybeSingle()
  if (!listing.data) redirect(next + "&status=unavailable")
  const { error } = await viewer.db.from("marketplace_job_claims").upsert({ job_id: job, requester_id: viewer.user.id, proof }, {
    onConflict: "job_id,requester_id", ignoreDuplicates: true,
  })
  redirect(next + "&status=" + (error ? "error" : "submitted"))
}
export default async function ClaimJobPage({ searchParams }: { searchParams: Promise<{ job?: string; status?: string }> }) {
  const { job, status } = await searchParams
  if (!uuid(job)) notFound()
  const { data } = await onboardingDb().from("jobs").select("title,company_name,is_claimed").eq("id", job).eq("status", "active").maybeSingle()
  if (!data) notFound()
  const viewer = await applicationViewer()
  if (!viewer) redirect(loginHref("/jobs/claim?job=" + job))
  const claim = await viewer.db.from("marketplace_job_claims").select("status").eq("job_id", job).eq("requester_id", viewer.user.id).maybeSingle()
  return <main className="mx-auto max-w-lg space-y-4 px-4 py-8 text-slate-900">
    <h1 className="text-xl font-bold">Claim or edit this listing</h1>
    <p className="font-semibold">{data.title} · {data.company_name}</p>
    {claim.data?.status === "approved" ? <Link className="font-bold text-indigo-700" href="/dashboard/hiring">Open your hiring dashboard</Link> :
      data.is_claimed ? <p>This listing has already been claimed.</p> :
      claim.data?.status === "pending" ? <p role="status">Claim submitted. GigWay will review your ownership evidence.</p> :
      claim.data?.status === "rejected" ? <p role="status">This claim was rejected. Contact GigWay support if you have additional evidence.</p> :
      <form action={submit} className="space-y-3 rounded-xl border bg-white p-4">
        <input type="hidden" name="job" value={job} />
        <label className="block text-sm font-semibold">How can we verify that you posted this opening?
          <textarea name="proof" className="mt-1 block w-full rounded-lg border p-2" minLength={10} maxLength={1000} required placeholder="Share the original post URL and how you represent the employer." />
        </label>
        <button className="rounded-lg bg-indigo-600 px-4 py-2 font-bold text-white">Request ownership</button>
      </form>}
    {["invalid","error","unavailable"].includes(status ?? "") && <p role="alert" className="text-sm text-red-700">The request could not be saved. Check the listing and try again.</p>}
  </main>
}
