import { redirect } from "next/navigation"
import { safeReturnTo } from "@/lib/auth/return-to"
import { withOnboardingIntent } from "@/lib/onboarding/entry"

export default async function Signup({ searchParams }: { searchParams: Promise<{ next?: string; intent?: string }> }) {
  const params = await searchParams
  const next = safeReturnTo(params.next, "")
  redirect(withOnboardingIntent("/login?mode=join" + (next ? "&next=" + encodeURIComponent(next) : ""), params.intent))
}
