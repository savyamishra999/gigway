import FreelancerLeads from "@/components/marketplace/FreelancerLeads"
import DirectTalent from "@/components/marketplace/DirectTalent"
import SmartVoiceEditor from "@/components/marketplace/SmartVoiceEditor"
import PurchaseButton from "@/components/marketplace/PurchaseButton"
import Link from "next/link"
import { ClipboardList, Link2, Plus, Search, Sparkles, Users } from "lucide-react"
import { QuickAction, rupees, surface } from "@/components/marketplace/WorkspaceUI"
import { notFound, redirect } from "next/navigation"
import PostWork from "@/components/onboarding/PostWork"
import { dashboard, isRole, roles } from "@/lib/onboarding/roles"
import { workspaceTabs } from "@/lib/onboarding/workspace-tabs"
import { withOpportunity } from "@/lib/onboarding/opportunity-return"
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
import PitchInvites from "@/components/marketplace/PitchInvites"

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
  if (role === "job_seeker" || role === "intern" || role === "consultant") {
    const result = await db.from("job_applications").select("id", { count: "exact", head: true })
      .eq(role === "consultant" ? "consultant_id" : "applicant_id", owner).in("status", active)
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
  params: Promise<{ role: string }>; searchParams: Promise<LocationParams & CandidateFilters & { post?: string; type?: string; tab?: string; next?: string }>
}) {
  const slug = (await params).role
  if (slug === "gig-partner" || slug === "consultant") redirect("/auth/post-login")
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
  const roleTabs = workspaceTabs[role]
  const requested = (role === "gig_partner" && query.tab === "candidates" ? "job-cvs" : query.tab) || (role === "job_seeker" && query.type === "internship" ? "internships" : "")
  const panel = roleTabs.find(([key]) => key === requested)?.[0] || roleTabs[0][0]
  const tabUrl = (key: string) => {
    const params = new URLSearchParams(listingQuery)
    params.set("tab", key)
    return dashboard(role) + "?" + params + "#work"
  }
  const candidateRole = role === "job_seeker" || role === "intern"
  const db = onboardingDb()
  const [balance, earnings, deals] = await Promise.all([
    db.rpc("marketplace_wallet_balance", { p_owner: user.id }),
    releasedEarnings(db, user.id),
    activeDeals(db, role, user.id),
  ])
  const wallet = panel === "wallet" ? await db.from("wallet_ledger").select("source_key,state,amount_paise")
    .eq("owner_id", user.id).order("created_at", { ascending: false }).limit(20) : null
  const money = (paise: number | null) => paise === null ? "Unavailable" : rupees(paise / 100)
  const quick = {
    employer: [
      ["Post work", "Jobs, internships and projects", dashboard(role) + "?post=1", Plus],
      ["Find talent", "Discover professionals", "/freelancers", Search],
    ],
    freelancer: [
      ["Offer a service", "Publish a freelance listing", "/gigs/new", Plus],
      ["Find projects", "Explore client projects", "/projects", Search],
    ],
    job_seeker: [["Smart Card", "Add your qualifications and skills", "/onboarding/setup/job_seeker", ClipboardList]],
    intern: [["Student Smart Card", "Add your college and skills", "/onboarding/setup/intern", ClipboardList]],
    gig_partner: [
      ["My Links", "Track the offers you shared", tabUrl("links"), Link2],
    ],
    consultant: [
      ["Browse talent", "Find available candidates", "/dashboard/consultant/talent", Users],
      ["Post work", "Publish a client vacancy", dashboard(role) + "?post=1", Plus],
      ["Partner program", "Explore referral opportunities", "/partners", Link2],
    ],
  }[role] as [string, string, string, typeof Plus][]
  const hold = balance.error || balance.data?.hold == null ? null : Number(balance.data.hold)
  const roleSetupPending = profile.role_metadata?.[role]?.setup_pending === true
  const profileSteps = [
    { label: "Basic details", complete: Boolean(profile.full_name && profile.username && profile.mobile_number && profile.city) },
    { label: "Role setup", complete: profile.onboarding_completed === true && !roleSetupPending },
    { label: "Profile photo", complete: Boolean(profile.avatar_url) },
    { label: "Headline and bio", complete: Boolean(profile.tagline?.trim() && profile.bio?.trim()) },
    ...(role === "employer" ? [] : [{ label: "Public skills", complete: Boolean(profile.skills?.length) }]),
  ]
  const profilePercent = Math.round(100 * profileSteps.filter(step => step.complete).length / profileSteps.length)
  const nextProfileStep = profileSteps.find(step => !step.complete)

  return <section className="min-h-screen bg-slate-50 px-3 pb-24 pt-4 text-slate-900 sm:px-6 lg:pb-12">
    <div className="mx-auto max-w-5xl space-y-4">
      <h1 className="text-xl font-bold">{roles[role].title} Dashboard</h1>
      <section aria-label="Profile completion" className={surface}>
        <div className="flex flex-wrap items-center gap-3">
          <div role="img" aria-label={`Profile ${profilePercent}% complete`} className="grid size-14 shrink-0 place-items-center rounded-full"
            style={{ background: `conic-gradient(#4f46e5 ${profilePercent}%, #e2e8f0 0)` }}>
            <span className="grid size-11 place-items-center overflow-hidden rounded-full bg-white text-xs font-bold text-indigo-700">
              {profile.avatar_url ? <img src={profile.avatar_url} alt="" className="size-full object-cover" /> : profilePercent + "%"}
            </span>
          </div>
          <h2 className="grow font-bold text-slate-900">Profile {profilePercent}% complete</h2>
          <Link href={roleSetupPending ? withOpportunity("/onboarding/setup/" + role, query.next) : "/profile/edit"} className="text-sm font-bold text-indigo-700">
            {roleSetupPending ? "Finish role setup" : nextProfileStep ? "Complete profile" : "Edit profile"}
          </Link>
        </div>
        {nextProfileStep && <p className="mt-2 text-sm text-slate-600">Next to complete · {nextProfileStep.label}</p>}
      </section>
      {(role === "employer" || role === "consultant") && <PostWork open={query.post === "1"} showTrigger={false} />}
      <section aria-label="Workspace summary" className="rounded-2xl bg-gradient-to-br from-indigo-700 via-indigo-900 to-slate-950 p-4 text-white shadow-sm sm:p-5">
        <dl className="grid min-w-0 grid-cols-3 gap-2 sm:gap-4">
          {[
            ["Total earnings", money(earnings)],
            ["On hold", money(hold)],
            [candidateRole || role === "employer" ? "Active applications" : "Active deals", deals === null ? "Unavailable" : String(deals)],
          ].map(([label, value]) => <div className="min-w-0" key={label}>
            <dt className="text-xs font-medium leading-tight text-indigo-100">{label}</dt>
            <dd className="mt-1 break-words text-base font-extrabold tabular-nums sm:text-2xl">{value}</dd>
          </div>)}
        </dl>
      </section>
      <section aria-label="Quick actions" className="grid grid-cols-2 gap-2.5">
        {quick.map(([title, detail, href, icon], index) => <QuickAction key={title} title={title} detail={detail} href={href} icon={icon} tone={index} />)}
      </section>
      <div id="work" className="scroll-mt-52 sm:scroll-mt-40" />

      {role === "gig_partner" && (panel === "job-cvs" || panel === "intern-cvs") ?
        <CandidateCatalog owner={user.id} filters={query} kind={panel === "intern-cvs" ? "intern" : "job"} /> :
        role === "gig_partner" && panel === "freelancers" ? <FreelancerCatalog owner={user.id} after={query.after} partnerName={profile.full_name || "GigPartner"} /> :
        panel !== "talent" && panel !== "leads" && panel !== "wallet" && panel !== "orders" && panel !== "interviews" && panel !== "profile" && panel !== "recruiting" &&
        <RoleWorkspace role={role} owner={{ id: user.id, name: profile.full_name || "GigPartner" }} filter={filter} includeLocal={query.mode === undefined} skills={profile.role_metadata?.[role]?.smart_card?.skills ?? []} listingType={role === "intern" || panel === "internships" ? "internship" : "job"} panel={panel} />}
      {role === "freelancer" && panel === "leads" && <FreelancerLeads owner={user.id} filter={filter}
        skills={profile.role_metadata?.freelancer?.smart_card?.skills ?? []} />}
      {role === "employer" && panel === "talent" && <DirectTalent owner={user.id} filter={filter} />}
      {role === "employer" && ["Company", "Organization / Team"].includes(profile.role_metadata?.employer?.entity) && <section className={surface}>
        <h2 className="font-bold">Company Page</h2>
        <p className="my-2 text-sm text-slate-600">Create or manage the company page you use to publish jobs and internships.</p>
        <div className="flex flex-wrap gap-3 text-sm font-semibold text-indigo-700">
          <Link href="/workplaces" className="underline">Manage Company Pages</Link>
          <Link href="/organizations/new" className="underline">Create Company Page</Link>
          <Link href="/verify" className="underline">Verify company</Link>
        </div>
      </section>}
      {["freelancer", "intern", "job_seeker"].includes(role) && <PurchaseButton product="talent_boost" enabled={["test", "live"].includes(process.env.MARKETPLACE_PAYMENTS_MODE ?? "")} />}
      {panel === "interviews" && <PitchInvites id={user.id} employer={role === "employer"} />}
      {panel === "orders" && <ServiceOrders owner={user.id} seller={role === "freelancer"} />}
      {role === "freelancer" && panel === "work" && <FreelancerSharePreference owner={user.id} />}
      {panel === "profile" && candidateRole && <Link className="font-bold text-indigo-700 underline" href={"/onboarding/setup/" + role}>Edit Smart Card</Link>}
      {(panel === "profile" && candidateRole || role === "freelancer" && panel === "work") && <SmartVoiceSection owner={user.id} />}
      {panel === "recruiting" && <RecruiterWorkspace id={user.id} consultant />}
      {panel === "wallet" && <section className={`${surface} space-y-3`}>
        <h2 className="font-bold">Wallet activity</h2>
        {wallet?.error ? <p role="alert">Wallet records are unavailable.</p> : !wallet?.data?.length ? <p>No wallet entries yet.</p> :
          <ul className="divide-y divide-slate-100">{wallet.data.map(entry => <li className="flex justify-between gap-2 py-2 text-sm" key={entry.source_key + entry.state}>
            <span className="capitalize text-slate-600">{entry.state}</span><strong>{money(Number(entry.amount_paise))}</strong>
          </li>)}</ul>}
        <Link href="/dashboard/wallet" className="inline-block font-bold text-indigo-700 underline">Open wallet and withdrawals</Link>
      </section>}
    </div>
  </section>
}

async function SmartVoiceSection({ owner }: { owner: string }) {
  const { data, error } = await onboardingDb().from("marketplace_smart_card_voice")
    .select("duration_seconds,share_with_employers").eq("owner_id", owner).maybeSingle()
  return error ? <p role="alert">Voice intro settings could not be loaded.</p> : <SmartVoiceEditor owner={owner} saved={data} />
}
