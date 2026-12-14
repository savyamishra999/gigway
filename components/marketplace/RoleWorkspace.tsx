import Link from "next/link"
import { onboardingDb } from "@/lib/onboarding/server"
import type { Role } from "@/lib/onboarding/roles"
import { filterListings, listingQueryParams, type ListingFilter } from "@/lib/marketplace/filter"
import { internshipTerms, type ListingType } from "@/lib/marketplace/internships"
import ResellService from "./ResellService"
import ApplicationActions from "./ApplicationActions"
import CandidateUpload from "./CandidateUpload"
import PurchaseButton from "./PurchaseButton"
import HiringCheckout from "./HiringCheckout"
import JobReferral from "./JobReferral"
import ApplicationTrackerRefresh from "./ApplicationTrackerRefresh"

const card = "min-w-0 break-words rounded-xl border border-brand-borderLight bg-white p-4"
const flow = ["applied", "viewed", "shortlisted", "interview", "joined"]
const labels: Record<string, string> = { applied: "Applied", viewed: "HR viewed", shortlisted: "Shortlisted", interview: "Interview", joined: "Joined", rejected: "Rejected" }

export default async function RoleWorkspace({ role, owner, filter, listingType = "job" }: { role: Role; owner: { id: string; name: string }; filter: ListingFilter; listingType?: ListingType }) {
  const db = onboardingDb()
  if (role === "freelancer") {
    const { data, error } = await db.from("gigs").select("id,title,price,delivery_days,status").eq("freelancer_id", owner.id).order("created_at", { ascending: false }).limit(30)
    return <section id="work" className="scroll-mt-48 space-y-3"><h2 className="text-xl font-bold">Your services</h2>
      {error ? <p role="alert">Services couldn’t be loaded.</p> : !data.length ? <p>Publish your first service to get started.</p> : data.map(gig => <article key={gig.id} className={card}>
        <Link className="font-bold underline" href={"/gigs/" + gig.id}>{gig.title}</Link>
        <p>₹{gig.price} · {gig.delivery_days} days · {gig.status}</p>
        <Link className="mt-2 inline-block text-brand-indigo underline" href={"/gigs/" + gig.id + "/edit"}>Edit service</Link>
        {gig.status === "active" && <PurchaseButton product="boost" target={gig.id} enabled={["test","live"].includes(process.env.MARKETPLACE_PAYMENTS_MODE ?? "")} />}
      </article>)}
      <Link className="block font-bold text-brand-indigo underline" href="/tools/verification">Verified Professional · ₹299 for 365 days after approval</Link>
    </section>
  }
  if (role === "employer" || role === "consultant") {
    const { data: jobs, error } = await db.from("jobs").select("id,title,status,hiring_commission,listing_type,stipend_type,stipend_amount,duration_months")
      .or("client_id.eq." + owner.id + ",poster_id.eq." + owner.id).order("created_at", { ascending: false }).limit(30)
    const ids = (jobs ?? []).map(job => job.id)
    const applications = ids.length ? await db.from("job_applications").select("id,job_id,status,joined_at,audio_intro_url,referred_by_partner_id,consultant_id,profiles:applicant_id(full_name),marketplace_application_files(application_id),marketplace_hiring_orders(status,mode,amount_paise)")
      .in("job_id", ids).order("created_at", { ascending: false }).limit(100) : { data: [], error: null }
    const candidates = role === "consultant" ? await db.from("marketplace_candidate_cv")
      .select("id,candidate_name,city,job_id").eq("consultant_id", owner.id).order("created_at", { ascending: false }).limit(50) : null
    const referralJobs = role === "consultant" ? await filterListings(db.from("jobs").select("id,title,hiring_commission,listing_type").eq("status","active"),filter)
      .gt("hiring_commission",0).neq("client_id",owner.id).limit(25) : null
    return <section id="work" className="scroll-mt-48 space-y-3"><h2 className="text-xl font-bold">{role === "consultant" ? "Client vacancies" : "Your jobs and applicants"}</h2>
      {error || applications.error ? <p role="alert">Vacancies or applications couldn’t be loaded.</p> : !jobs?.length ? <p>Post a vacancy to start receiving applications.</p> : jobs.map(job => <article className={card} key={job.id}>
        <h3 className="font-bold"><Link href={"/jobs/" + job.id}>{job.title}</Link></h3>
        <p>{job.listing_type === "internship" ? "Internship" : "Job"} · {job.status} · ₹{job.hiring_commission} fee per referred hire</p>
        {job.listing_type === "internship" && <p>{internshipTerms(job)}</p>}
        <Link href={"/jobs/" + job.id + "/edit"} className="mt-1 inline-block text-brand-indigo underline">Edit job</Link>
        <ul className="mt-3 space-y-3">{applications.data?.filter(application => application.job_id === job.id).map(application => {
          const profile = Array.isArray(application.profiles) ? application.profiles[0] : application.profiles
          const payment = application.marketplace_hiring_orders?.find(order=>order.mode===process.env.MARKETPLACE_PAYMENTS_MODE)
          return <li key={application.id} className="border-t pt-3"><p>{profile?.full_name || "Applicant"}</p>
            <ApplicationActions id={application.id} status={application.status} />
            {payment?.status === "paid" ? <p className="mt-2 font-semibold">Hiring fee paid</p> :
              payment?.status === "refunded" ? <p className="mt-2">Hiring fee refunded</p> :
              application.status === "joined" && application.joined_at && (payment || Number(job.hiring_commission)>=1) &&
              (application.referred_by_partner_id || application.consultant_id) &&
              <HiringCheckout application={application.id} amount={payment ? Number(payment.amount_paise)/100 : Number(job.hiring_commission)} />}
            {application.audio_intro_url && application.marketplace_application_files && <audio aria-label="Applicant voice intro" controls preload="none" src={"/api/marketplace/application-file/" + application.id + "?kind=audio"} className="mt-2 max-w-full" />}
            {application.marketplace_application_files && <a href={"/api/marketplace/application-file/" + application.id} className="mt-2 inline-block underline">Download submitted resume</a>}
          </li>
        })}</ul>
      </article>)}
      {role === "consultant" && <Link href="/dashboard/consultant/talent" className="block font-bold text-brand-indigo underline">Browse talent by city and skill</Link>}
      {role === "consultant" && <>
        <h2 className="text-xl font-bold">Jobs and internships you can refer</h2>
        {referralJobs?.data?.map(job=><article key={job.id} className={card}><b>{job.title}</b><p>{job.listing_type === "internship" ? "Internship" : "Job"}</p><JobReferral id={job.id} title={job.title}/></article>)}
        <CandidateUpload jobs={(jobs ?? []).filter(job => job.status === "active")} />
        {candidates?.data?.map(candidate => <article key={candidate.id} className={card}>
          <b>{candidate.candidate_name}</b><p>{candidate.city} · {jobs?.find(job => job.id === candidate.job_id)?.title || "Vacancy"}</p>
        </article>)}
      </>}
    </section>
  }
  const jobQuery = filterListings(db.from("jobs").select("id,title,company_name,hiring_commission,listing_type,stipend_type,stipend_amount,duration_months").eq("status", "active"), filter)
    .order("created_at", { ascending: false }).limit(24)
  if (role === "job_seeker") {
    const [jobs, applications] = await Promise.all([
      jobQuery.eq("listing_type", listingType).neq("client_id", owner.id),
      db.from("job_applications").select("id,job_id,status,jobs(title,listing_type)").eq("applicant_id", owner.id).order("created_at", { ascending: false }).limit(50),
    ])
    return <section id="work" className="scroll-mt-48 space-y-4"><h2 className="text-xl font-bold">{listingType === "internship" ? "Internships" : "Job feed"}</h2>
      <nav aria-label="Opportunity type" className="flex flex-wrap gap-2">
        {(["job", "internship"] as const).map(type => <Link key={type} href={"/dashboard/job-seeker?type=" + type + "&" + listingQueryParams(filter) + "#work"}
          aria-current={type === listingType ? "page" : undefined}
          className={`rounded-lg border px-4 py-2 font-bold ${type === listingType ? "bg-brand-indigo text-white" : "bg-white text-brand-indigo"}`}>{type === "internship" ? "Internships" : "Jobs"}</Link>)}
      </nav>
      {jobs.error ? <p role="alert">Opportunities couldn’t be loaded.</p> : !jobs.data.length ? <p>No matching {listingType === "internship" ? "internships" : "jobs"}.</p> : jobs.data.map(job => <article key={job.id} className={card}>
        <Link className="font-bold underline" href={"/jobs/" + job.id}>{job.title}</Link><p className="mb-2">{job.company_name}</p>
        {job.listing_type === "internship" && <p className="mb-2 text-sm">{internshipTerms(job)}</p>}
        {applications.data?.some(item => item.job_id === job.id) ? <p>Application submitted</p> : <ApplicationActions job={job.id} />}
      </article>)}
      <h2 className="text-xl font-bold">Application tracker</h2>
      {!!applications.data?.some(item => !["joined", "rejected"].includes(item.status)) && <ApplicationTrackerRefresh />}
      {applications.error ? <p role="alert">Applications couldn’t be loaded.</p> : !applications.data.length ? <p>Your applications will appear here.</p> : applications.data.map(item => <article key={item.id} className={card}>
        <Link className="font-bold underline" href={"/jobs/" + item.job_id}>{(Array.isArray(item.jobs) ? item.jobs[0] : item.jobs)?.title || "View opportunity"}</Link>
        <p>{labels[item.status] || item.status}</p>
        {item.status !== "rejected" && <ol className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
          {flow.map((step, index) => <li key={step} aria-current={item.status === step ? "step" : undefined}
            className={"rounded-lg p-2 " + (index <= flow.indexOf(item.status) ? "bg-brand-indigo text-white" : "bg-brand-ivory")}>{labels[step]}</li>)}
        </ol>}
      </article>)}
    </section>
  }
  const [services, jobs, links] = await Promise.all([
    filterListings(db.from("gigs").select("id,title,description,price,is_boosted,boost_expires_at").eq("status", "active"), filter)
      .order("created_at", { ascending: false }).limit(30),
    jobQuery.gt("hiring_commission", 0),
    db.from("gig_partner_links").select("slug,item_type,item_id,final_price,clicks,marketplace_service_orders(status)").eq("partner_id", owner.id).order("created_at", { ascending: false }).limit(30),
  ])
  const boosted = (service: { is_boosted: boolean; boost_expires_at: string | null }) => Number(service.is_boosted && !!service.boost_expires_at && Date.parse(service.boost_expires_at) > Date.now())
  return <section id="work" className="scroll-mt-48 space-y-3">
    <h2 className="text-xl font-bold">Reseller catalog</h2>
    {services.error ? <p role="alert">Services couldn’t be loaded.</p> : !services.data.length ? <p>No services match this mode and city.</p> : services.data.sort((a,b) => boosted(b) - boosted(a)).map(service => <article className={card} key={service.id}>
      <h3 className="font-bold">{service.title}</h3><p className="mb-2">Base price ₹{service.price}</p><ResellService listing={service} partner={owner.name} />
    </article>)}
    <h2 className="text-xl font-bold">Jobs and internships with hiring commissions</h2>
    {jobs.error ? <p role="alert">Referral listings couldn’t be loaded.</p> : !jobs.data.length ? <p>No matching commission listings.</p> : jobs.data.map(job => <article className={card} key={job.id}>
      <Link href={"/jobs/" + job.id} className="font-bold underline">{job.title}</Link>
      <p>{job.listing_type === "internship" ? "Internship" : "Job"} · ₹{job.hiring_commission} hiring fee per joining</p>
      {job.listing_type === "internship" && <p>{internshipTerms(job)}</p>}
      <JobReferral id={job.id} title={job.title}/>
    </article>)}
    <h2 id="share" className="text-xl font-bold">Your share links</h2>
    {links.error ? <p role="alert">Share links couldn’t be loaded.</p> : !links.data.length ? <p>Create an offer to see it here.</p> : links.data.map(link => <article className={card} key={link.slug}>
      <Link href={link.item_type === "job" ? "/jobs/" + link.item_id + "?referral=" + link.slug : "/checkout/partner/" + link.slug} className="font-bold underline">{link.item_type === "job" ? "Open job referral" : "Open offer · ₹" + link.final_price}</Link>
      <p>{link.clicks} clicks · {link.marketplace_service_orders.filter(order => ["requested","active","delivered"].includes(order.status)).length} open requests · {link.marketplace_service_orders.filter(order => order.status === "approved").length} approved deliveries</p>
    </article>)}
  </section>
}
