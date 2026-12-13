import { redirect } from "next/navigation"
import { RoleCards } from "@/components/onboarding/MarketplaceSetup"
import { setupViewer } from "@/lib/onboarding/server"

export default async function SelectRolePage() {
  const { profile } = await setupViewer()
  if (!profile?.mobile_number || !profile.city) redirect("/onboarding/profile")
  return <><h1 className="mb-6 text-h2 font-extrabold">How do you want to use GigWay?</h1><RoleCards /></>
}
