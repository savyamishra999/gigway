import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import PostWork from "@/components/onboarding/PostWork"
import { dashboard, isRole, roles } from "@/lib/onboarding/roles"
import { setupDestination, setupViewer } from "@/lib/onboarding/server"
import RoleWorkspace from "@/components/marketplace/RoleWorkspace"
import ServiceOrders from "@/components/marketplace/ServiceOrders"
import RecruiterWorkspace from "@/components/marketplace/RecruiterWorkspace"
import { onboardingDb } from "@/lib/onboarding/server"
import { listingFilter } from "@/lib/marketplace/filter-server"

export default async function RoleDashboard({ params, searchParams }: {
  params: Promise<{ role: string }>; searchParams: Promise<{ post?: string; mode?: string; city?: string }>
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
  const filter = await listingFilter(query, profile.city ?? "")
  const listingQuery = new URLSearchParams({ mode: filter.mode, ...(filter.city && filter.mode === "local" ? { city: filter.city } : {}) })
  const wallet = await onboardingDb().from("wallet_ledger").select("source_key,state,amount_paise")
    .eq("owner_id", user.id).order("created_at", { ascending: false }).limit(20)
  return <section className="min-h-screen bg-brand-ivory px-4 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-8 lg:pb-12 text-brand-midnight">
    <div className="mx-auto max-w-4xl space-y-6 break-words">
      <h1 className="text-h2 font-extrabold">{roles[role].title} dashboard</h1>
      {(role === "employer" || role === "consultant") && <PostWork open={query.post === "1"} />}
      <div className="grid gap-4 sm:grid-cols-2">
        {roles[role].actions.map(([label, href]) => <Link key={href} href={href === "/jobs" || href === "/gigs" ? href + "?" + listingQuery : href} className="rounded-2xl border border-brand-borderLight bg-white p-5 font-bold shadow-soft">{label}</Link>)}
      </div>
      <RoleWorkspace role={role} owner={{ id: user.id, name: profile.full_name || "GigPartner" }} filter={filter} />
      {role === "employer" && <ServiceOrders owner={user.id} seller={false} />}
      {role === "freelancer" && <ServiceOrders owner={user.id} seller />}
      {(role === "job_seeker" || role === "consultant") && <RecruiterWorkspace id={user.id} consultant={role === "consultant"} />}
      {role !== "gig_partner" && <section id="share" className="scroll-mt-48 rounded-xl border bg-white p-5"><h2 className="font-bold">Share &amp; Earn</h2><Link href="/partners" className="text-brand-indigo underline">Explore the partner program</Link></section>}
      <section id="wallet" className="scroll-mt-48 rounded-xl border bg-white p-5">
        <h2 className="font-bold">Wallet</h2>
        {wallet.error ? <p>Wallet records are unavailable.</p> : !wallet.data.length ? <p>No wallet entries yet.</p> :
          <ul>{wallet.data.map(entry => <li key={entry.source_key + entry.state}>₹{(Number(entry.amount_paise) / 100).toLocaleString("en-IN")} · {entry.state}</li>)}</ul>}
        <Link href="/dashboard/wallet" className="mt-2 inline-block font-bold text-brand-indigo underline">Open wallet and withdrawals</Link>
      </section>
      <Link href="/onboarding/select-role" className="inline-block font-bold text-brand-indigo">+ Add another role</Link>
    </div>
    <nav aria-label="Dashboard navigation" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t bg-white pb-[env(safe-area-inset-bottom)] text-center text-xs font-bold lg:hidden">
      {[[dashboard(role), "Home"], ["#work", "Work / Gigs"], ["#share", "Share & Earn"], ["#wallet", "Wallet"]].map(([href,label]) =>
        <Link key={href} className="flex min-h-14 items-center justify-center px-1" href={href}>{label}</Link>)}
    </nav>
  </section>
}
