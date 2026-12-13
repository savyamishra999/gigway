import { notFound, redirect } from "next/navigation"
import Link from "next/link"
import { RoleFields, SetupForm } from "@/components/onboarding/MarketplaceSetup"
import { isRole, roles } from "@/lib/onboarding/roles"
import { setupViewer } from "@/lib/onboarding/server"

export default async function SetupRolePage({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params
  if (!isRole(role)) notFound()
  const { profile } = await setupViewer()
  if (!profile?.mobile_number || !profile.city) redirect("/onboarding/profile")
  const unlocked = profile.unlocked_roles.includes(role)
  return <>
    <Link className="mb-4 inline-block text-brand-indigo underline" href="/onboarding/select-role">Choose another role</Link>
    <h1 className="mb-5 text-h2 font-extrabold">{roles[role].title} setup</h1>
    <SetupForm role={role} operation={unlocked ? "switch" : "setup"}>
      {unlocked ? <p>This role is ready. Continue to switch to it.</p> : <RoleFields role={role} city={profile.city} />}
    </SetupForm>
  </>
}
