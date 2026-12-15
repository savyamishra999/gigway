import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { getViewer } from "@/lib/auth/server"
import { loginHref } from "@/lib/auth/return-to"
import { onboardingDb, readSetup } from "@/lib/onboarding/server"
import { withOpportunity } from "@/lib/onboarding/opportunity-return"
import { readPitch } from "@/lib/marketplace/candidate-pitches"
import { isPitchSlug } from "@/lib/marketplace/candidate-terms"
import { uuid } from "@/lib/marketplace/applications"
import MaskedCandidate from "@/components/marketplace/MaskedCandidate"
import WalletForm from "@/components/marketplace/WalletForm"
import HiringCheckout from "@/components/marketplace/HiringCheckout"

export default async function CandidatePitch({ slug, candidate, kind }: { slug: string; candidate: string; kind?: "job" | "intern" }) {
  if (!isPitchSlug(slug) || !uuid(candidate)) notFound()
  const path = kind ? "/talent/" + kind + "/" + candidate + "?ref=" + slug : "/candidate-pitch/" + slug + "/" + candidate
  const type = kind === "intern" ? "internship" : kind
  const talentPitch = kind ? await readPitch(slug, candidate) : null
  if (kind && (!talentPitch || ![type, "both"].includes(talentPitch.profile.candidate_type))) notFound()
  const user = await getViewer()
  if (!user) redirect(loginHref(path))
  const profile = await readSetup(user.id)
  if (!profile || profile.is_banned) notFound()
  const employer = profile.unlocked_roles.includes("employer")
  const partner = profile.unlocked_roles.includes("gig_partner")
  if (!employer && !partner) return <section className="mx-auto max-w-xl space-y-4 px-4 py-8">
    <h1 className="text-h2 font-bold">Candidate referral</h1>
    <Link className="font-bold text-brand-indigo underline" href={withOpportunity("/onboarding/setup/employer", path)}>Set up Employer role to view this candidate</Link>
  </section>
  const pitch = talentPitch ?? await readPitch(slug, candidate)
  if (!pitch || (!employer && pitch.partnerId !== user.id)) notFound()

  const eligibleEmployer = employer && user.id !== candidate && user.id !== pitch.partnerId
  const db = onboardingDb()
  const [listings, requests] = eligibleEmployer ? await Promise.all([
    db.from("jobs").select("id,title,hiring_commission").eq("status", "active").gte("hiring_commission", 1)
      .or("client_id.eq." + user.id + ",poster_id.eq." + user.id)
      .in("listing_type", type ? [type] : pitch.profile.candidate_type === "both" ? ["job","internship"] : [pitch.profile.candidate_type])
      .order("created_at", { ascending: false }).limit(100),
    db.from("marketplace_pitch_invites").select("id,status,job_id,interview_at,jobs(title,hiring_commission),application:application_id(id,status,joined_at,marketplace_hiring_orders(status,mode,amount_paise))")
      .eq("pitch_slug", slug).eq("employer_id", user.id).limit(100),
  ]) : [null, null]
  const sent = new Set(requests?.data?.filter(request => request.status === "accepted" ||
    (request.status === "pending" && Date.parse(request.interview_at) > Date.now())).map(request => request.job_id))
  const available = listings?.data?.filter(listing => !sent.has(listing.id))
  const paid = kind && requests?.data?.some(invite => {
    const application = Array.isArray(invite.application) ? invite.application[0] : invite.application
    return application?.marketplace_hiring_orders.some(order => order.mode === "live" && order.status === "paid")
  })
  const contact = paid ? await db.from("profiles").select("full_name,mobile_number,contact_email,role_metadata")
    .eq("id", candidate).eq("allow_recruiter_unlock", true).eq("is_banned", false)
    .eq("candidate_pitch_consent_at", pitch.consentAt).maybeSingle() : null
  const resume = contact?.data?.role_metadata?.job_seeker?.resumePath
  const resumeLink = typeof resume === "string" && resume.startsWith(candidate + "/") && resume.endsWith(".pdf")
    ? await db.storage.from("marketplace-onboarding").createSignedUrl(resume, 60, { download: true }) : null
  return <section className="mx-auto max-w-2xl space-y-5 px-4 py-8">
    <h1 className="text-xl font-extrabold">{kind === "intern" ? "Masked Student Card" : kind === "job" ? "Masked CV Card" : "Candidate referral"}</h1>
    <article className="rounded-xl border bg-white p-4 text-brand-midnight">
      <MaskedCandidate profile={pitch.profile} slug={employer ? slug : undefined} />
      {kind && <p className="mt-3 rounded-lg bg-indigo-50 p-2 text-sm font-semibold text-indigo-800">Verified by GigWay ? Contact unlocks immediately after confirmed hiring payment.</p>}
      {contact?.data && <div className="mt-3 space-y-1 border-t pt-3">
        <p className="font-bold">{contact.data.full_name}</p>
        {contact.data.mobile_number && <p>{contact.data.mobile_number}</p>}
        {contact.data.contact_email && <p>{contact.data.contact_email}</p>}
        {resumeLink?.data && <a href={resumeLink.data.signedUrl} className="font-bold text-indigo-700 underline">Download r?sum?</a>}
      </div>}
    </article>
    {eligibleEmployer && <section className="space-y-3 rounded-xl border bg-white p-4 text-brand-midnight">
      <h2 className="text-lg font-bold">Hire / Schedule Interview</h2>
      <p className="text-sm">Send an interview request for one of your listings. If the candidate accepts and later joins, mark them Joined in your Employer dashboard and pay the hiring fee through Razorpay.</p>
      {sent.size > 0 && <Link href="/dashboard/employer?tab=interviews#work" className="block font-bold text-brand-indigo underline">View interview requests</Link>}
      {requests?.data?.map(invite => {
        const application = Array.isArray(invite.application) ? invite.application[0] : invite.application
        const job = Array.isArray(invite.jobs) ? invite.jobs[0] : invite.jobs
        if (application?.status !== "joined" || !application.joined_at || !job) return null
        const payment = application.marketplace_hiring_orders.find(row => row.mode === process.env.MARKETPLACE_PAYMENTS_MODE)
        const fee = payment ? Number(payment.amount_paise) / 100 : Number(job.hiring_commission)
        return <div key={invite.id} className="rounded-lg border p-3">
          <p className="font-bold">{job.title}</p>
          {payment?.status === "paid" ? <p>Hiring fee paid.</p> : payment?.status === "refunded" ? <p>Hiring fee refunded.</p> :
            fee >= 1 && <HiringCheckout application={application.id} amount={fee} />}
        </div>
      })}
      {listings?.error || requests?.error ? <p role="alert">Listings could not be loaded.</p> : !available?.length ? (
        <Link className="inline-block font-bold text-brand-indigo underline" href={pitch.profile.candidate_type === "internship" ? "/jobs/new?type=internship" : "/jobs/new"}>Post an opportunity with a hiring fee</Link>
      ) : <WalletForm endpoint="/api/marketplace/candidate-pitches" label="Send interview request">
        <input type="hidden" name="operation" value="invite" /><input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="candidate" value={candidate} />
        <label className="block">Job or internship<select name="job" required defaultValue="" className="block w-full rounded-lg border bg-white p-2">
          <option value="">Select a listing</option>
          {available.map(job => <option key={job.id} value={job.id}>{job.title} · ₹{Number(job.hiring_commission).toLocaleString("en-IN")} hiring fee</option>)}
        </select></label>
        <label className="block">Proposed interview time (IST)<input required type="datetime-local" name="slot" className="block max-w-full rounded-lg border bg-white p-2" /></label>
        <label className="block">Interview instructions<textarea required name="instructions" maxLength={600} rows={3}
          placeholder="Add the meeting link or venue and any instructions." className="block w-full rounded-lg border bg-white p-2" /></label>
      </WalletForm>}
    </section>}
  </section>
}
