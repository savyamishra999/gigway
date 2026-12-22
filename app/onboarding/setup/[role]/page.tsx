import { notFound, redirect } from "next/navigation"
import { RoleFields, SetupForm } from "@/components/onboarding/MarketplaceSetup"
import { isDirectRole, isRole, roles, rolesForTrack } from "@/lib/onboarding/roles"
import { setupViewer } from "@/lib/onboarding/server"
import { indiaLocation, legacyIndiaLocation } from "@/lib/marketplace/india-location"
import { opportunityReturn, withOpportunity } from "@/lib/onboarding/opportunity-return"

export default async function SetupRolePage({ params, searchParams }: { params: Promise<{ role: string }>; searchParams: Promise<{ next?: string }> }) {
  const { role } = await params
  if (!isRole(role)) notFound()
  const { profile } = await setupViewer()
  const next = opportunityReturn((await searchParams).next)
  if (!profile?.mobile_number || !profile.home_state || !profile.home_district) redirect(withOpportunity("/onboarding/profile", next))
  if (!isDirectRole(role) || !rolesForTrack(profile.account_track).includes(role)) redirect("/onboarding/select-role")
  const completed = profile.unlocked_roles.includes(role) && profile.role_metadata?.[role]?.setup_pending !== true
  const smartRole = role === "job_seeker" || role === "intern" || role === "freelancer"
  const unlocked = completed && !smartRole
  return <>
    <h1 className="mb-2 text-xl font-bold">{roles[role].title} setup</h1>
    <p className="mb-4 text-sm text-slate-600">{unlocked ? "Open your Employer workspace." : "Add the details for this role to open your workspace."}</p>
    <SetupForm submitLabel={unlocked ? "Open Employer dashboard" : "Save and open dashboard"} role={role} operation={unlocked ? "switch" : "setup"}>
      <input type="hidden" name="next" value={next} />
      {unlocked ? null : <RoleFields role={role} details={profile.role_metadata?.[role]} location={indiaLocation(profile.home_state, profile.home_district) ?? legacyIndiaLocation(profile.city)} />}
      {smartRole && !profile.skills?.length && <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="publish_skills" value="yes" />
        <span>Show these skills on my public profile</span>
      </label>}
    </SetupForm>
  </>
}
