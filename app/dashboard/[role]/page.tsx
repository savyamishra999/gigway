import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import PostWork from "@/components/onboarding/PostWork"
import { dashboard, isRole, roles } from "@/lib/onboarding/roles"
import { setupDestination, setupViewer } from "@/lib/onboarding/server"

export default async function RoleDashboard({ params, searchParams }: {
  params: Promise<{ role: string }>; searchParams: Promise<{ post?: string }>
}) {
  const slug = (await params).role
  const role = Object.keys(roles).find(key => isRole(key) && roles[key].slug === slug)
  if (!isRole(role)) notFound()
  const { profile } = await setupViewer()
  const destination = setupDestination(profile)
  if (destination.startsWith("/onboarding")) redirect(destination)
  if (!profile?.unlocked_roles.includes(role)) redirect("/onboarding/setup/" + role)
  if (profile.active_role !== role) redirect(dashboard(profile.active_role))
  return <section className="min-h-screen bg-brand-ivory px-4 py-10 text-brand-midnight">
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-h2 font-extrabold">{roles[role].title} dashboard</h1>
      {role === "employer" && <PostWork open={(await searchParams).post === "1"} />}
      <div className="grid gap-4 sm:grid-cols-2">
        {roles[role].actions.map(([label, href]) => <Link key={href} href={href} className="rounded-2xl border border-brand-borderLight bg-white p-5 font-bold shadow-soft">{label}</Link>)}
      </div>
      <Link href="/onboarding/select-role" className="inline-block font-bold text-brand-indigo">+ Add another role</Link>
    </div>
  </section>
}
