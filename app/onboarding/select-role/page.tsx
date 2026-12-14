import { redirect } from "next/navigation"
import { RoleCards } from "@/components/onboarding/MarketplaceSetup"
import { setupViewer } from "@/lib/onboarding/server"
import { opportunityReturn, withOpportunity } from "@/lib/onboarding/opportunity-return"

export default async function SelectRolePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { profile } = await setupViewer()
  const next = opportunityReturn((await searchParams).next)
  if (!profile?.mobile_number || !profile.city) redirect(withOpportunity("/onboarding/profile", next))
  return <><h1 className="mb-6 text-h2 font-extrabold">How do you want to use GigWay?</h1><RoleCards next={next} /></>
}
