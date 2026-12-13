import { redirect } from "next/navigation"
import { setupDestination, setupViewer } from "@/lib/onboarding/server"

export default async function OnboardingPage() {
  redirect(setupDestination((await setupViewer()).profile))
}
