import Link from "next/link"
import { ArrowRight, BriefcaseBusiness, ClipboardList, GraduationCap, Link2, Package, Plus, Search, Sparkles, Users, Wallet } from "lucide-react"
import { QuickAction, SegmentedLinks, rupees, surface } from "@/components/marketplace/WorkspaceUI"
import { notFound, redirect } from "next/navigation"
import PostWork from "@/components/onboarding/PostWork"
import { dashboard, isRole, roles } from "@/lib/onboarding/roles"
import { setupDestination, setupViewer } from "@/lib/onboarding/server"
import RoleWorkspace from "@/components/marketplace/RoleWorkspace"
import ServiceOrders from "@/components/marketplace/ServiceOrders"
import RecruiterWorkspace from "@/components/marketplace/RecruiterWorkspace"
import { onboardingDb } from "@/lib/onboarding/server"
import { listingFilter } from "@/lib/marketplace/filter-server"
import { listingQueryParams, type LocationParams } from "@/lib/marketplace/filter"
import FreelancerSharePreference from "@/components/marketplace/FreelancerSharePreference"
import FreelancerCatalog from "@/components/marketplace/FreelancerCatalog"
import CandidateCatalog, { type CandidateFilters } from "@/components/marketplace/CandidateCatalog"
import CandidateProfileEditor from "@/components/marketplace/CandidateProfileEditor"
import PitchInvites from "@/components/marketplace/PitchInvites"

const tabs = {
  employer: [["work", "Listings"], ["interviews", "Interviews"], ["orders", "Service Orders"], ["wallet", "Wallet"]],
  freelancer: [["work", "Services"], ["orders", "Orders"], ["wallet", "Wallet"]],
  job_seeker: [["work", "Jobs"], ["internships", "Internships"], ["applications", "Applications"], ["interviews", "Interviews"], ["profile", "Profile & CV"], ["wallet", "Wallet"]],
  gig_partner: [["services", "Services"], ["jobs", "Jobs"], ["internships", "Internships"], ["freelancers", "Freelancers"], ["job-cvs", "Job CVs"], ["intern-cvs", "Intern CVs"], ["links", "My Links"], ["wallet", "Wallet"]],
  consultant: [["work", "Vacancies"], ["referrals", "Refer Jobs"], ["submissions", "Candidates"], ["recruiting", "Recruiting Inbox"], ["wallet", "Wallet"]],
} as const

async function releasedEarnings(db: ReturnType<typeof onboardingDb>, owner: string) {
  let total = 0
  let cursor: string | undefined
  const pageSize = 500
  for (;;) {
    let query = db.from("wallet_ledger").select("id,amount_paise").eq("owner_id", owner)
      .eq("type", "credit").eq("state", "available").order("id").limit(pageSize)
    if (cursor) query = query.gt("id", cursor)
    const { data, error } = await query
    if (error) return null
    total += data.reduce((sum, entry) => sum + Number(entry.amount_paise), 0)
    if (data.length < pageSize) return total
    cursor = data[data.length - 1].id
  }
}

async function activeDeals(db: ReturnType<typeof onboardingDb>, role: keyof typeof roles, owner: string) {
  const active = ["applied", "viewed", "shortlisted", "interview"]
  if (role === "job_seeker" || role === "consultant") {
    const result = await db.from("job_applications").select("id", { count: "exact", head: true })
      .eq(role === "job_seeker" ? "applicant_id" : "consultant_id", owner).in("status", active)
    return result.error ? null : result.count
  }
  if (role === "employer") {
    const result = await db.from("job_applications").select("id,jobs!inner(id)", { count: "exact", head: true })
      .or("client_id.eq." + owner + ",poster_id.eq." + owner, { referencedTable: "jobs" }).in("status", active)
    return result.error ? null : result.count
  }
  const orders = db.from("orders").select("id", { count: "exact", head: true })
    .eq(role === "freelancer" ? "freelancer_id" : "partner_id", owner)
    .eq("mode", "live").eq("payment_status", "paid").in("work_status", ["in_progress", "delivered", "disputed"])
  const [paid, extra] = await Promise.all([
    orders,
    role === "gig_partner"
      ? db.from("job_applications").select("id", { count: "exact", head: true }).eq("referred_by_partner_id", owner).in("status", active)
      : db.from("marketplace_service_orders").select("id", { count: "exact", head: true }).eq("seller_id", owner).in("status", ["requested", "active", "delivered"]),
  ])
  return paid.error || extra.error ? null : (paid.count ?? 0) + (extra.count ?? 0)
}

export default async function RoleDashboard({ params, searchParams }: {
  params: Promise<{ role: string }>; searchParams: Promise<LocationParams & CandidateFilters & { post?: string; type?: string; tab?: string }>
}) {
  const slug = (await params).role
  const role = Object.keys(roles).find(key => isRole(key) && roles[key].slug === slug)
  if (!isRole(role)) notFound()
  const { profile, user } = await setupViewer()
  const destination = setupDestination(profile)
  if (destination.startsWith("/onboarding")) redirect(destination)
  if (!profile?.unlocked_roles.includes(role)) redirect("/onboarding/setup/" + role)
  if (profile.active_role !== role) redirect(dashboard(profile.active_role))
  const query = await searchParams
  const filter = await listingFilter(query, profile)
  const listingQuery = listingQueryParams(filter)
  const roleTabs = tabs[role]
  const catalogTabs = role === "gig_partner" ? roleTabs.filter(([key]) => key !== "links" && key !== "wallet") : roleTabs
  const requested = (role === "gig_partner" && query.tab === "candidates" ? "job-cvs" : query.tab) || (role === "job_seeker" && query.type === "internship" ? "internships" : "")
  const panel = roleTabs.find(([key]) => key === requested)?.[0] || roleTabs[0][0]
  const tabUrl = (key: string) => {
    const params = new URLSearchParams(listingQuery)
    params.set("tab", key)
    return dashboard(role) + "?" + params + "#work"
  }
  const db = onboardingDb()
  const [balance, earnings, deals] = await Promise.all([
    db.rpc("marketplace_wallet_balance", { p_owner: user.id }),
    releasedEarnings(db, user.id),
    activeDeals(db, role, user.id),
  ])
  const wallet = panel === "wallet" ? await db.from("wallet_ledger").select("source_key,state,amount_paise")
    .eq("owner_id", user.id).order("created_at", { ascending: false }).limit(20) : null
  const money = (paise: number | null) => paise === null ? "Unavailable" : rupees(paise / 100)
  const primary = {
    employer: ["/jobs/new", "Post a job"],
    freelancer: ["/gigs/new", "Offer a service"],
    job_seeker: [tabUrl("work"), "Find jobs"],
    gig_partner: [tabUrl("services"), "Find offers"],
    consultant: ["/dashboard/consultant/talent", "Browse talent"],
  }[role]
  const quick = {
    employer: [
      ["Post work", "Jobs, internships and projects", dashboard(role) + "?post=1", Plus],
      ["Find talent", "Discover professionals", "/freelancers", Search],
      ["Interviews", "Manage candidate requests", tabUrl("interviews"), Users],
      ["Booked services", "Track service orders", tabUrl("orders"), Package],
    ],
    freelancer: [
      ["Offer a service", "Publish a freelance listing", "/gigs/new", Plus],
      ["Find projects", "Explore client projects", "/projects", Search],
      ["Orders", "Track work and deliveries", tabUrl("orders"), ClipboardList],
      ["Wallet", "Balance and withdrawals", "/dashboard/wallet", Wallet],
    ],
    job_seeker: [
      ["Find jobs", "Browse local and remote jobs", tabUrl("work"), Search],
      ["Internships", "Paid and certificate roles", tabUrl("internships"), GraduationCap],
      ["Resume score", "Review your resume", "/tools/resume-analyzer", ClipboardList],
      ["Create a pitch", "Prepare an application", "/tools/pitch", Sparkles],
    ],
    gig_partner: [
      ["Share services", "Set your own margin", tabUrl("services"), Package],
      ["Refer candidates", "Share a masked profile", tabUrl("job-cvs"), Users],
      ["Hiring referrals", "Browse commission jobs", tabUrl("jobs"), BriefcaseBusiness],
      ["My Links", "Track the offers you shared", tabUrl("links"), Link2],
    ],
    consultant: [
      ["Browse talent", "Find available candidates", "/dashboard/consultant/talent", Users],
      ["Post work", "Publish a client vacancy", dashboard(role) + "?post=1", Plus],
      ["Recruiting inbox", "Review opted-in CV alerts", tabUrl("recruiting"), ClipboardList],
      ["Partner program", "Explore referral opportunities", "/partners", Link2],
    ],
  }[role] as [string, string, string, typeof Plus][]
  const hold = balance.error || balance.data?.hold == null ? null : Number(balance.data.hold)

  return <section className="min-h-screen bg-slate-50 px-3 pb-24 pt-4 text-slate-900 sm:px-6 lg:pb-12">
    <div className="mx-auto max-w-5xl space-y-4">
      <h1 className="text-xl font-bold">{roles[role].title} Dashboard</h1>
      {(role === "employer" || role === "consultant") && <PostWork open={query.post === "1"} showTrigger={false} />}
      <section aria-label="Workspace summary" className="space-y-4 rounded-2xl bg-gradient-to-br from-indigo-700 via-indigo-900 to-slate-950 p-4 text-white shadow-sm sm:p-5">
        <dl className="grid min-w-0 grid-cols-3 gap-2 sm:gap-4">
          {[
            ["Total earnings", money(earnings)],
            ["On hold", money(hold)],
            [role === "job_seeker" || role === "employer" ? "Active applications" : "Active deals", deals === null ? "Unavailable" : String(deals)],
          ].map(([label, value]) => <div className="min-w-0" key={label}>
            <dt className="text-xs font-medium leading-tight text-indigo-100">{label}</dt>
            <dd className="mt-1 break-words text-base font-extrabold tabular-nums sm:text-2xl">{value}</dd>
          </div>)}
        </dl>
        <Link href={primary[0]} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm font-bold text-indigo-900 hover:bg-indigo-50">{primary[1]}<ArrowRight className="size-4" aria-hidden="true" /></Link>
      </section>
      <section aria-label="Quick actions" className="grid grid-cols-2 gap-2.5">
        {quick.map(([title, detail, href, icon], index) => <QuickAction key={title} title={title} detail={detail} href={href} icon={icon} tone={index} />)}
      </section>
      <div id="work" className="sticky top-[105px] z-20 -mx-3 scroll-mt-[105px] bg-slate-50/95 px-3 py-2 backdrop-blur sm:-mx-6 sm:px-6">
        <SegmentedLinks label={role === "gig_partner" ? "GigPartner catalog" : "Workspace sections"} items={catalogTabs.map(([key, text]) => ({ href: tabUrl(key), text, active: panel === key }))} />
      </div>

      {role === "gig_partner" && (panel === "job-cvs" || panel === "intern-cvs") ?
        <CandidateCatalog owner={user.id} filters={query} kind={panel === "intern-cvs" ? "intern" : "job"} /> :
        role === "gig_partner" && panel === "freelancers" ? <FreelancerCatalog owner={user.id} after={query.after} partnerName={profile.full_name || "GigPartner"} /> :
        panel !== "wallet" && panel !== "orders" && panel !== "interviews" && panel !== "profile" && panel !== "recruiting" &&
        <RoleWorkspace role={role} owner={{ id: user.id, name: profile.full_name || "GigPartner" }} filter={filter} listingType={panel === "internships" ? "internship" : "job"} panel={panel} />}
      {panel === "interviews" && <PitchInvites id={user.id} employer={role === "employer"} />}
      {panel === "orders" && <ServiceOrders owner={user.id} seller={role === "freelancer"} />}
      {role === "freelancer" && panel === "work" && <FreelancerSharePreference owner={user.id} />}
      {panel === "profile" && <><CandidateProfileEditor id={user.id} /><RecruiterWorkspace id={user.id} consultant={false} /></>}
      {panel === "recruiting" && <RecruiterWorkspace id={user.id} consultant />}
      {panel === "wallet" && <section className={`${surface} space-y-3`}>
        <h2 className="font-bold">Wallet activity</h2>
        {wallet?.error ? <p role="alert">Wallet records are unavailable.</p> : !wallet?.data?.length ? <p>No wallet entries yet.</p> :
          <ul className="divide-y divide-slate-100">{wallet.data.map(entry => <li className="flex justify-between gap-2 py-2 text-sm" key={entry.source_key + entry.state}>
            <span className="capitalize text-slate-600">{entry.state}</span><strong>{money(Number(entry.amount_paise))}</strong>
          </li>)}</ul>}
        <Link href="/dashboard/wallet" className="inline-block font-bold text-indigo-700 underline">Open wallet and withdrawals</Link>
      </section>}
      <Link href="/onboarding/select-role" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-indigo-700"><Plus className="size-4" aria-hidden="true" /> Add another role</Link>
    </div>
  </section>
}
