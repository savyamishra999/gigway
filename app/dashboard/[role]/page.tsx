import { isAdminEmail } from "@/lib/admin/access"
import { getViewer } from "@/lib/auth/server"
import FreelancerLeads from "@/components/marketplace/FreelancerLeads"
import DirectTalent from "@/components/marketplace/DirectTalent"
import SmartVoiceEditor from "@/components/marketplace/SmartVoiceEditor"
import PurchaseButton from "@/components/marketplace/PurchaseButton"
import Link from "next/link"
import { Link2, Plus, Users } from "lucide-react"
import { QuickAction, rupees, surface } from "@/components/marketplace/WorkspaceUI"
import { notFound, redirect } from "next/navigation"
import PostWork from "@/components/onboarding/PostWork"
import { dashboard, isRole, roles } from "@/lib/onboarding/roles"
import { workspaceTabs } from "@/lib/onboarding/workspace-tabs"
import { withOpportunity } from "@/lib/onboarding/opportunity-return"
import { hasMarketplaceBasics, pendingSetupRole, setupDestination, setupViewer } from "@/lib/onboarding/server"
import RoleWorkspace from "@/components/marketplace/RoleWorkspace"
import ServiceOrders from "@/components/marketplace/ServiceOrders"
import RecruiterWorkspace from "@/components/marketplace/RecruiterWorkspace"
import { onboardingDb } from "@/lib/onboarding/server"
import { listingFilter } from "@/lib/marketplace/filter-server"
import { listingQueryParams, type LocationParams } from "@/lib/marketplace/filter"
import FreelancerCatalog from "@/components/marketplace/FreelancerCatalog"
import CandidateCatalog, { type CandidateFilters } from "@/components/marketplace/CandidateCatalog"
import PitchInvites from "@/components/marketplace/PitchInvites"
import MarketplaceModeSwitch from "@/components/marketplace/MarketplaceMode"
import WorkspaceNavigation from "@/components/layout/WorkspaceNavigation"
import { Suspense } from "react"
import { managedJobFilter } from "@/lib/jobs/server"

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
    const ownership = await managedJobFilter(owner)
    if (!ownership) return null
    const pageSize = 100
    let after: string | undefined
    let count = 0
    while (true) {
      let jobs = db.from("jobs").select("id").or(ownership).order("id").limit(pageSize)
      if (after) jobs = jobs.gt("id", after)
      const listings = await jobs
      if (listings.error) return null
      if (!listings.data.length) return count
      const applications = await db.from("job_applications").select("id", { count: "exact", head: true })
        .in("job_id", listings.data.map(listing => listing.id)).in("status", active)
      if (applications.error || applications.count === null) return null
      count += applications.count
      if (listings.data.length < pageSize) return count
      after = listings.data.at(-1)?.id
    }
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
  const viewer = await getViewer()
  if (isAdminEmail(viewer?.email)) redirect("/admin")
  const slug = (await params).role
  if (slug === "gig-partner" || slug === "consultant") redirect("/auth/post-login")
  const role = Object.keys(roles).find(key => isRole(key) && roles[key].slug === slug)
  if (!isRole(role)) notFound()
  const { profile, user } = await setupViewer()
  const destination = setupDestination(profile)
  if (!destination.startsWith("/dashboard/")) redirect(destination)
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
  const activityLabel = candidateRole || role === "employer" ? "Active applications" : "Active deals"
  const showLocation = role === "employer" && panel === "talent" ||
    role === "freelancer" && panel === "leads" ||
    candidateRole && (panel === "work" || panel === "internships")
  const quick = {
    employer: [
      ["Post work", "Jobs, internships and projects", dashboard(role) + "?post=1", Plus],
      ["Manage applicants", "View applicants and unlock phone numbers", "/dashboard/hiring", Users],
    ],
    freelancer: [
      ["Offer a service", "Publish a freelance listing", "/gigs/new", Plus],
    ],
    job_seeker: [],
    intern: [],
    gig_partner: [
      ["My Links", "Track the offers you shared", tabUrl("links"), Link2],
    ],
    consultant: [
      ["Browse talent", "Find available candidates", "/dashboard/consultant/talent", Users],
      ["Post work", "Publish a client vacancy", dashboard(role) + "?post=1", Plus],
      ["Partner program", "Explore referral opportunities", "/partners", Link2],
    ],
  }[role] as [string, string, string, typeof Plus][]
  const roleSetupPending = profile.role_metadata?.[role]?.setup_pending === true
  const draftRole = pendingSetupRole(profile)
  const profileSteps = [
    { label: "Basic details", complete: Boolean(profile.full_name && hasMarketplaceBasics(profile)) },
    { label: "Role setup", complete: profile.onboarding_completed === true && !roleSetupPending },
    { label: "Profile photo", complete: Boolean(profile.avatar_url) },
    { label: "Headline and bio", complete: Boolean(profile.tagline?.trim() && profile.bio?.trim()) },
    ...(role === "employer" ? [] : [{ label: "Smart Card skills", complete: Boolean(profile.role_metadata?.[role]?.smart_card?.skills?.length) }]),
  ]
  const profilePercent = Math.round(100 * profileSteps.filter(step => step.complete).length / profileSteps.length)
  const nextProfileStep = profileSteps.find(step => !step.complete)

  return <section className="min-h-screen bg-slate-50 px-3 pb-24 pt-4 text-slate-900 sm:px-6 lg:pb-12">
    <div className="mx-auto max-w-5xl space-y-4">
      <h1 className="text-xl font-bold">{roles[role].title} Dashboard</h1>
      {nextProfileStep && <section aria-label="Profile completion" className={surface}>
        <div className="flex flex-wrap items-center gap-3">
          <div role="img" aria-label={`Profile ${profilePercent}% complete`} className="grid size-14 shrink-0 place-items-center rounded-full"
            style={{ background: `conic-gradient(#4f46e5 ${profilePercent}%, #e2e8f0 0)` }}>
            <span className="grid size-11 place-items-center overflow-hidden rounded-full bg-white text-xs font-bold text-indigo-700">
              {profile.avatar_url ? <img src={profile.avatar_url} alt="" className="size-full object-cover" /> : profilePercent + "%"}
            </span>
          </div>
          <h2 className="grow font-bold text-slate-900">Profile {profilePercent}% complete</h2>
          <Link href={nextProfileStep.label === "Basic details" ? "/onboarding/profile" : roleSetupPending || nextProfileStep.label === "Smart Card skills" ? withOpportunity("/onboarding/setup/" + role, query.next) : "/profile/edit"} className="text-sm font-bold text-indigo-700">
            {roleSetupPending ? "Finish role setup" : "Complete profile"}
          </Link>
        </div>
        {nextProfileStep && <p className="mt-2 text-sm text-slate-600">Next to complete · {nextProfileStep.label}</p>}
      </section>}
      {draftRole && draftRole !== role && <Link href={"/onboarding/setup/" + draftRole} className="inline-flex text-sm font-bold text-indigo-700 underline">
        Continue {roles[draftRole].title} setup
      </Link>}
      {(role === "employer" || role === "consultant") && <PostWork open={query.post === "1"} showTrigger={false} />}
      <Suspense fallback={<SummaryCard activityLabel={activityLabel} loading />}>
        <WorkspaceSummary owner={user.id} role={role} activityLabel={activityLabel} />
      </Suspense>
      {quick.length > 0 && <section aria-label="Quick actions" className="grid gap-2.5 sm:grid-cols-2">
        {quick.map(([title, detail, href, icon], index) => <QuickAction key={title} title={title} detail={detail} href={href} icon={icon} tone={index} />)}
      </section>}
      <div id="work" className="min-w-0 space-y-3 scroll-mt-20">
        <Suspense fallback={null}><WorkspaceNavigation role={role} /></Suspense>
        {showLocation && <Suspense fallback={null}><MarketplaceModeSwitch /></Suspense>}
      </div>

      <Suspense fallback={<p role="status" className={surface}>Loading workspace listings...</p>}>
        {role === "gig_partner" && (panel === "job-cvs" || panel === "intern-cvs") ?
          <CandidateCatalog owner={user.id} filters={query} kind={panel === "intern-cvs" ? "intern" : "job"} /> :
          role === "gig_partner" && panel === "freelancers" ? <FreelancerCatalog owner={user.id} after={query.after} partnerName={profile.full_name || "GigPartner"} /> :
          panel !== "talent" && panel !== "leads" && panel !== "wallet" && panel !== "orders" && panel !== "interviews" && panel !== "profile" && panel !== "recruiting" &&
          <RoleWorkspace role={role} owner={{ id: user.id, name: profile.full_name || "GigPartner" }} filter={filter} includeLocal={query.mode === undefined} skills={profile.role_metadata?.[role]?.smart_card?.skills ?? []} listingType={role === "intern" || panel === "internships" ? "internship" : "job"} panel={panel} />}
        {role === "freelancer" && panel === "leads" && <FreelancerLeads owner={user.id} filter={filter}
          skills={profile.role_metadata?.freelancer?.smart_card?.skills ?? []} />}
        {role === "employer" && panel === "talent" && <DirectTalent owner={user.id} filter={filter} />}
      </Suspense>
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
      <Suspense fallback={<p role="status" className={surface}>Loading workspace details...</p>}>
        {panel === "interviews" && <PitchInvites id={user.id} employer={role === "employer"} />}
        {panel === "orders" && <ServiceOrders owner={user.id} seller={role === "freelancer"} />}
        {panel === "profile" && (candidateRole || role === "freelancer") && <section className={surface}>
          <div className="flex flex-wrap gap-4 font-semibold text-indigo-700">
            <Link className="underline" href={"/onboarding/setup/" + role}>Edit Smart Card</Link>
            {role === "freelancer" && <Link className="underline" href="/profile/edit">Edit public portfolio</Link>}
          </div>
        </section>}
        {panel === "profile" && (candidateRole || role === "freelancer") && <SmartVoiceSection owner={user.id} />}
        {panel === "recruiting" && <RecruiterWorkspace id={user.id} consultant />}
      </Suspense>
      {panel === "wallet" && <Suspense fallback={<p role="status" className={surface}>Loading wallet activity...</p>}>
        <WalletActivity owner={user.id} />
      </Suspense>}
    </div>
  </section>
}

async function SmartVoiceSection({ owner }: { owner: string }) {
  const { data, error } = await onboardingDb().from("marketplace_smart_card_voice")
    .select("duration_seconds,share_with_employers").eq("owner_id", owner).maybeSingle()
  return error ? <p role="alert">Voice intro settings could not be loaded.</p> : <SmartVoiceEditor owner={owner} saved={data} />
}

const money = (paise: number | null) => paise === null ? "Unavailable" : rupees(paise / 100)

function SummaryCard({ activityLabel, earnings, hold, deals, loading = false }: {
  activityLabel: string; earnings?: number | null; hold?: number | null; deals?: number | null; loading?: boolean
}) {
  return <section aria-label="Workspace summary" aria-busy={loading} className="rounded-2xl bg-gradient-to-br from-indigo-700 via-indigo-900 to-slate-950 p-4 text-white shadow-sm sm:p-5">
    <dl className="grid min-w-0 grid-cols-3 gap-2 sm:gap-4">
      {[
        ["Total earnings", money(earnings ?? null)],
        ["On hold", money(hold ?? null)],
        [activityLabel, deals == null ? "Unavailable" : String(deals)],
      ].map(([label, value]) => <div className="min-w-0" key={label}>
        <dt className="text-xs font-medium leading-tight text-indigo-100">{label}</dt>
        <dd className="mt-1 break-words text-base font-extrabold tabular-nums sm:text-2xl">{loading ? <span aria-label="Loading" className="inline-block h-4 w-9 rounded bg-white/25 align-middle" /> : value}</dd>
      </div>)}
    </dl>
  </section>
}

async function WorkspaceSummary({ owner, role, activityLabel }: { owner: string; role: keyof typeof roles; activityLabel: string }) {
  const db = onboardingDb()
  const [balance, earnings, deals] = await Promise.all([
    db.rpc("marketplace_wallet_balance", { p_owner: owner }),
    releasedEarnings(db, owner),
    activeDeals(db, role, owner),
  ])
  const hold = balance.error || balance.data?.hold == null ? null : Number(balance.data.hold)
  return <SummaryCard activityLabel={activityLabel} earnings={earnings} hold={hold} deals={deals} />
}

async function WalletActivity({ owner }: { owner: string }) {
  const wallet = await onboardingDb().from("wallet_ledger").select("source_key,state,amount_paise")
    .eq("owner_id", owner).order("created_at", { ascending: false }).limit(20)
  return <section className={`${surface} space-y-3`}>
    <h2 className="font-bold">Wallet activity</h2>
    {wallet.error ? <p role="alert">Wallet records are unavailable.</p> : !wallet.data?.length ? <p>No wallet entries yet.</p> :
      <ul className="divide-y divide-slate-100">{wallet.data.map(entry => <li className="flex justify-between gap-2 py-2 text-sm" key={entry.source_key + entry.state}>
        <span className="capitalize text-slate-600">{entry.state}</span><strong>{money(Number(entry.amount_paise))}</strong>
      </li>)}</ul>}
    <Link href="/dashboard/wallet" className="inline-block font-bold text-indigo-700 underline">Open wallet and withdrawals</Link>
  </section>
}
