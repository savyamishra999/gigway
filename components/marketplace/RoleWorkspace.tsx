import Link from "next/link"
import { BadgeCheck, BriefcaseBusiness, GraduationCap, Link2, Package } from "lucide-react"
import { IconTile, StatusBadge, rupees, surface } from "./WorkspaceUI"
import { CopyShareLink } from "./ReferralShare"
import { onboardingDb, readSetup } from "@/lib/onboarding/server"
import { managedJobFilter } from "@/lib/jobs/server"
import type { Role } from "@/lib/onboarding/roles"
import { filterListings, type ListingFilter } from "@/lib/marketplace/filter"
import { internshipTerms, type ListingType } from "@/lib/marketplace/internships"
import ResellService from "./ResellService"
import ApplicationActions from "./ApplicationActions"
import CandidateUpload from "./CandidateUpload"
import PurchaseButton from "./PurchaseButton"
import HiringCheckout from "./HiringCheckout"
import JobReferral from "./JobReferral"
import ApplicationTrackerRefresh from "./ApplicationTrackerRefresh"
import { MarkApplicantsViewed } from "./ApplicantContact"

const card = surface + " space-y-3 break-words"
const flow = ["applied", "viewed", "shortlisted", "interview", "joined"]
const labels: Record<string, string> = { applied: "Applied", viewed: "HR viewed", shortlisted: "Shortlisted", interview: "Interview", joined: "Joined", rejected: "Rejected" }

export default async function RoleWorkspace({ role, owner, filter, listingType = "job", panel = "work", skills = [], includeLocal = false }: { role: Role; owner: { id: string; name: string }; filter: ListingFilter; listingType?: ListingType; panel?: string; skills?: string[]; includeLocal?: boolean }) {
  const db = onboardingDb()
  if (role === "freelancer") {
    const { data, error } = await db.from("gigs").select("id,title,price,delivery_days,status").eq("freelancer_id", owner.id).order("created_at", { ascending: false }).limit(30)
    return <section className="space-y-3"><h2 className="text-xl font-bold">Your services</h2>
      {error ? <p role="alert">Services couldn’t be loaded.</p> : !data.length ? <p>Publish your first service to get started.</p> : data.map(gig => <article key={gig.id} className={card}>
        <div className="flex items-start gap-3"><IconTile icon={Package} />
          <Link className="min-w-0 font-bold hover:text-indigo-700" href={"/gigs/" + gig.id}>{gig.title}</Link>
        </div>
        <p>₹{gig.price} · {gig.delivery_days} days · {gig.status}</p>
        <Link className="mt-2 inline-block text-brand-indigo underline" href={"/gigs/" + gig.id + "/edit"}>Edit service</Link>
        {gig.status === "active" && <PurchaseButton product="boost" target={gig.id} enabled={["test","live"].includes(process.env.MARKETPLACE_PAYMENTS_MODE ?? "")} />}
      </article>)}
      <Link className="block font-bold text-brand-indigo underline" href="/verify">Get a Blue Tick</Link>
    </section>
  }
  if (role === "employer" || role === "consultant") {
    const ownership = role === "employer" ? await managedJobFilter(owner.id) : "client_id.eq." + owner.id + ",poster_id.eq." + owner.id
    if (!ownership) return <p role="alert">Listing permissions could not be loaded.</p>
    const { data: jobs, error } = await db.from("jobs").select("id,title,status,hiring_commission,listing_type,stipend_type,stipend_amount,duration_months,source_note")
      .or(ownership).order("created_at", { ascending: false }).limit(30)
    const ids = (jobs ?? []).map(job => job.id)
    const applications = ids.length ? await db.from("job_applications").select("id,job_id,status,joined_at,viewed_at,audio_intro_url,referred_by_partner_id,consultant_id,profiles:applicant_id(full_name),marketplace_application_files(resume_path),marketplace_smart_applications(card),marketplace_hiring_orders(status,mode,amount_paise)")
      .in("job_id", ids).order("created_at", { ascending: false }).limit(100) : { data: [], error: null }
    const candidates = role === "consultant" ? await db.from("marketplace_candidate_cv")
      .select("id,candidate_name,city,job_id").eq("consultant_id", owner.id).order("created_at", { ascending: false }).limit(50) : null
    const referralJobs = role === "consultant" ? await filterListings(db.from("jobs").select("id,title,hiring_commission,listing_type").eq("status","active"),filter)
      .gt("hiring_commission",0).neq("client_id",owner.id).limit(25) : null
    return <section className="space-y-3">{panel === "work" && <><h2 className="text-lg font-bold">{role === "consultant" ? "Client vacancies" : "Your jobs and applicants"}</h2>
      {error || applications.error ? <p role="alert">Vacancies or applications couldn’t be loaded.</p> : !jobs?.length ? <p>Post a vacancy to start receiving applications.</p> : jobs.map(job => <article className={card} key={job.id}>
        <div className="flex items-start gap-3"><IconTile icon={job.listing_type === "internship" ? GraduationCap : BriefcaseBusiness} />
          <h3 className="min-w-0 font-bold"><Link href={"/jobs/" + job.id}>{job.title}</Link></h3>
          <span className="ml-auto shrink-0"><StatusBadge value={job.status} /></span>
        </div>
        <p>{job.listing_type === "internship" ? "Internship" : "Job"} · {job.status} · ₹{job.hiring_commission} fee per referred hire</p>
        {job.listing_type === "internship" && <p>{internshipTerms(job)}</p>}
        {role === "employer" && job.status === "active" && <PurchaseButton product="featured_job" target={job.id}
          enabled={["test", "live"].includes(process.env.MARKETPLACE_PAYMENTS_MODE ?? "")} />}
        <Link href={"/jobs/" + job.id + "/edit"} className="mt-1 inline-block text-brand-indigo underline">Edit job</Link>
        {job.source_note && <Link href={"/dashboard/hiring?job=" + job.id} className="block text-brand-indigo underline">View claimed listing applicants</Link>}
        {!job.source_note && <MarkApplicantsViewed kind="job" listing={job.id} ids={applications.data?.filter(application => application.job_id === job.id && !application.viewed_at).map(application => application.id) ?? []} />}
        {!job.source_note && <ul className="mt-3 space-y-3">{applications.data?.filter(application => application.job_id === job.id).map(application => {
          const profile = Array.isArray(application.profiles) ? application.profiles[0] : application.profiles
          const files = application.marketplace_application_files
          const resume = (Array.isArray(files) ? files[0] : files)?.resume_path
          const relation = application.marketplace_smart_applications
          const smart = (Array.isArray(relation) ? relation[0] : relation)?.card
          const payment = application.marketplace_hiring_orders?.find(order=>order.mode===process.env.MARKETPLACE_PAYMENTS_MODE)
          return <li key={application.id} className="space-y-2 rounded-xl bg-slate-50 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">{profile?.full_name || "Applicant"}</p><StatusBadge value={application.status} /></div>
            <ApplicationActions id={application.id} status={application.status} />
            {payment?.status === "paid" ? <p className="mt-2 font-semibold">Hiring fee paid</p> :
              payment?.status === "refunded" ? <p className="mt-2">Hiring fee refunded</p> :
              application.status === "joined" && application.joined_at && (payment || Number(job.hiring_commission)>=1) &&
              (application.referred_by_partner_id || application.consultant_id) &&
              <HiringCheckout application={application.id} amount={payment ? Number(payment.amount_paise)/100 : Number(job.hiring_commission)} />}
            {smart && <div className="rounded-lg bg-white p-3 text-sm">
              <p className="font-semibold">{smart.qualification} · {smart.experience}</p>
              {!!smart.college && <p>{smart.college}</p>}
              {Array.isArray(smart.skills) && <p>{smart.skills.join(", ")}</p>}
              {smart.amount != null && <p>Expected monthly pay ? &#8377;{Number(smart.amount).toLocaleString("en-IN")}</p>}
            </div>}
            {application.audio_intro_url && application.marketplace_application_files && <audio aria-label="Applicant voice intro" controls preload="none" src={"/api/marketplace/application-file/" + application.id + "?kind=audio"} className="mt-2 max-w-full" />}
            {resume && <a href={"/api/marketplace/application-file/" + application.id} className="mt-2 inline-block underline">Download submitted resume</a>}
          </li>
        })}</ul>}
      </article>)}</>}
      {role === "consultant" && panel === "referrals" && <>
        <h2 className="text-lg font-bold">Jobs and internships you can refer</h2>
        {referralJobs?.error ? <p role="alert">Could not load referral listings.</p> : !referralJobs?.data?.length && <p>No matching commission listings in this mode.</p>}
        {referralJobs?.data?.map(job=><article key={job.id} className={card}><b>{job.title}</b><p>{job.listing_type === "internship" ? "Internship" : "Job"}</p><JobReferral id={job.id} title={job.title}/></article>)}
      </>}
      {role === "consultant" && panel === "submissions" && <>
        <h2 className="text-lg font-bold">Candidate submissions</h2>
        <Link href="/dashboard/consultant/talent" className="block font-bold text-brand-indigo underline">Browse talent by city and skill</Link>
        <CandidateUpload jobs={(jobs ?? []).filter(job => job.status === "active")} />
        {candidates?.data?.map(candidate => <article key={candidate.id} className={card}>
          <b>{candidate.candidate_name}</b><p>{candidate.city} · {jobs?.find(job => job.id === candidate.job_id)?.title || "Vacancy"}</p>
        </article>)}
      </>}
    </section>
  }
  const jobQuery = filterListings(db.from("jobs").select("id,title,company_name,hiring_commission,listing_type,stipend_type,stipend_amount,duration_months,skills_required").eq("status", "active"), filter)
    .order("created_at", { ascending: false }).limit(24)
  if (role === "job_seeker" || role === "intern") {
    const localJobs = includeLocal && filter.mode === "online" && filter.location
      ? filterListings(db.from("jobs").select("id,title,company_name,hiring_commission,listing_type,stipend_type,stipend_amount,duration_months,skills_required")
        .eq("status", "active"), { mode: "local", location: filter.location })
        .eq("listing_type", listingType).neq("client_id", owner.id).order("created_at", { ascending: false }).limit(16)
      : { data: [], error: null }
    const [jobs, applications, local, setup] = await Promise.all([
      jobQuery.eq("listing_type", listingType).neq("client_id", owner.id),
      db.from("job_applications").select("id,job_id,status,jobs(title,listing_type)").eq("applicant_id", owner.id).order("created_at", { ascending: false }).limit(50),
      localJobs,
      readSetup(owner.id),
    ])
    const skillSet = new Set(skills.map(skill => skill.trim().toLowerCase()))
    const matches = (values: string[] | null) => (values ?? []).filter(skill => skillSet.has(skill.toLowerCase())).length
    const recommended = [...(local.data ?? []), ...(jobs.data ?? [])].sort((a, b) => matches(b.skills_required) - matches(a.skills_required))
    return <section className="space-y-4">
      {panel !== "applications" && <><h2 className="text-lg font-bold">{listingType === "internship" ? "Internships" : "Job feed"}</h2>
      {jobs.error || local.error ? <p role="alert">Opportunities couldn’t be loaded.</p> : !recommended.length ? <p>No matching {listingType === "internship" ? "internships" : "jobs"}.</p> : recommended.map(job => <article key={job.id} className={card}>
        <Link className="font-bold underline" href={"/jobs/" + job.id}>{job.title}</Link><p className="mb-2">{job.company_name}</p>
        {job.listing_type === "internship" && <p className="mb-2 text-sm">{internshipTerms(job)}</p>}
        {applications.data?.some(item => item.job_id === job.id) ? <p>Application submitted</p> :
          <ApplicationActions job={job.id} internship={job.listing_type === "internship"} hasMobile={/^[0-9]{10}$/.test(setup?.mobile_number ?? "")}
            hasDistrict={Boolean(setup?.home_state && setup?.home_district)} extraApplyEnabled={process.env.MARKETPLACE_PAYMENTS_MODE === "live"} />}
      </article>)}
      </>}
      {panel === "applications" && <><h2 className="text-lg font-bold">Application tracker</h2>
      {!!applications.data?.some(item => !["joined", "rejected"].includes(item.status)) && <ApplicationTrackerRefresh />}
      {applications.error ? <p role="alert">Applications couldn’t be loaded.</p> : !applications.data.length ? <p>Your applications will appear here.</p> : applications.data.map(item => <article key={item.id} className={card}>
        <Link className="font-bold underline" href={"/jobs/" + item.job_id}>{(Array.isArray(item.jobs) ? item.jobs[0] : item.jobs)?.title || "View opportunity"}</Link>
        <StatusBadge value={item.status} />
        {item.status !== "rejected" && <ol className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
          {flow.map((step, index) => <li key={step} aria-current={item.status === step ? "step" : undefined}
            className={"rounded-lg p-2 " + (index <= flow.indexOf(item.status) ? "bg-brand-indigo text-white" : "bg-brand-ivory")}>{labels[step]}</li>)}
        </ol>}
      </article>)}</>}
    </section>
  }
  if (panel === "links") {
    const links = await db.from("gig_partner_links").select("slug,item_type,item_id,final_price,clicks,marketplace_service_orders(status)")
      .eq("partner_id", owner.id).order("created_at", { ascending: false }).limit(30)
    return <section className="space-y-3"><h2 className="text-lg font-bold">My Links</h2>
      {links.error ? <p role="alert">Share links couldn?t be loaded.</p> : !links.data.length ? <p>Create an offer to see it here.</p> : links.data.map(link => {
        const href = link.item_type === "job" ? "/jobs/" + link.item_id + "?referral=" + link.slug : "/checkout/partner/" + link.slug
        const orders = link.marketplace_service_orders
        return <article className={card} key={link.slug}>
          <div className="flex items-center gap-3"><IconTile icon={Link2} /><div className="min-w-0">
            <Link href={href} className="font-bold hover:text-indigo-700">{link.item_type === "job" ? "Open hiring referral" : "Open service offer"}</Link>
            <p className="text-sm text-slate-600">{link.clicks} clicks{link.item_type === "service" ? " ? " + rupees(Number(link.final_price)) : ""}</p>
          </div></div>
          {link.item_type === "service" && <p className="text-sm text-slate-600">{orders.filter(order => ["requested","active","delivered"].includes(order.status)).length} open requests ? {orders.filter(order => order.status === "approved").length} approved deliveries</p>}
          <CopyShareLink href={href} />
        </article>
      })}
    </section>
  }

  const badge = (label: string) => <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800"><BadgeCheck className="size-3.5" aria-hidden="true" />{label}</span>
  if (panel === "jobs" || panel === "internships") {
    const jobs = await jobQuery.gte("hiring_commission", 1).eq("listing_type", panel === "internships" ? "internship" : "job")
    return <section className="space-y-3"><h2 className="text-lg font-bold">{panel === "internships" ? "Internships with referral fees" : "Jobs with referral fees"}</h2>
      {jobs.error ? <p role="alert">Referral listings could not be loaded.</p> : !jobs.data.length ? <p>No matching commission listings in this mode.</p> :
        <div className="grid gap-3 sm:grid-cols-2">{jobs.data.map(job => {
          const internship = job.listing_type === "internship"
          const detail = internship ? internshipTerms(job) : job.company_name
          return <article className={card} key={job.id}>
            <div className="flex items-start gap-3"><IconTile icon={internship ? GraduationCap : BriefcaseBusiness} tone={2} /><div className="min-w-0">
              <Link href={"/jobs/" + job.id} className="font-bold hover:text-indigo-700">{job.title}</Link>
              {detail && <p className="text-sm text-slate-600">{detail}</p>}
            </div></div>
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">{rupees(Number(job.hiring_commission))} hiring fee</p>{badge("75% Commission")}</div>
            <JobReferral id={job.id} title={job.title} detail={detail || undefined} />
          </article>
        })}</div>}
    </section>
  }

  const services = await filterListings(db.from("gigs").select("id,title,description,category,price,is_boosted,boost_expires_at").eq("status", "active"), filter)
    .order("created_at", { ascending: false }).limit(30)
  const boosted = (service: { is_boosted: boolean; boost_expires_at: string | null }) => Number(service.is_boosted && !!service.boost_expires_at && Date.parse(service.boost_expires_at) > Date.now())
  return <section className="space-y-3"><h2 className="text-lg font-bold">Services to resell</h2>
    {services.error ? <p role="alert">Services couldn?t be loaded.</p> : !services.data.length ? <p>No matching services in this mode.</p> :
      <div className="grid gap-3 sm:grid-cols-2">{services.data.sort((a,b) => boosted(b) - boosted(a)).map(service => <article className={card} key={service.id}>
        <div className="flex items-start gap-3"><IconTile icon={Package} /><div className="min-w-0">
          <Link href={"/gigs/" + service.id} className="font-bold hover:text-indigo-700">{service.title}</Link>
          {service.category && <p className="text-sm capitalize text-slate-600">{service.category}</p>}
        </div></div>
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">{rupees(Number(service.price))} base price</p>{badge("Earn Custom Margin")}</div>
        <ResellService listing={service} partner={owner.name} />
      </article>)}</div>}
  </section>
}
