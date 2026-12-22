import { redirect } from "next/navigation"
import { RoleCards } from "@/components/onboarding/MarketplaceSetup"
import { setupViewer } from "@/lib/onboarding/server"
import { opportunityReturn, withOpportunity } from "@/lib/onboarding/opportunity-return"
import { rolesForTrack } from "@/lib/onboarding/roles"

export default async function SelectRolePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { profile } = await setupViewer()
  const next = opportunityReturn((await searchParams).next)
  if (!profile?.mobile_number || !profile.home_state || !profile.home_district) redirect(withOpportunity("/onboarding/profile", next))
  return <>
    <h1 className="mb-4 text-xl font-bold">How do you want to use GigWay?</h1>
    {profile.account_track === "unassigned" && <p className="mb-4 text-sm text-slate-600">Choose hiring as an Employer, or work as a Freelancer, Job Seeker or Intern. You can switch between the three talent roles after setup.</p>}
    <RoleCards next={next} allowed={rolesForTrack(profile.account_track)} />
  </>
}
