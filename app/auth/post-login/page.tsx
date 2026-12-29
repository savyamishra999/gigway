import { redirect } from "next/navigation"
import { onboardingDb, readSetup, setupDestination } from "@/lib/onboarding/server"
import { getViewer } from "@/lib/auth/server"
import { safeReturnTo, loginHref } from "@/lib/auth/return-to"
import { withOnboardingIntent } from "@/lib/onboarding/entry"
import { after } from "next/server"
import { journeyFromIntent } from "@/lib/onboarding/activation"
import { recordActivation } from "@/lib/onboarding/activation-server"

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || "tellitorg1@gmail.com")
  .split(",").map(e => e.trim().toLowerCase())

export default async function PostLoginPage({ searchParams }: { searchParams: Promise<{ next?: string; intent?: string }> }) {
  const query = await searchParams
  const requested = safeReturnTo(query.next, "")
  const next = /^\/(?:home|dashboard)?(?:[?#]|$)/.test(requested) ? "" : requested
  const user = await getViewer()

  if (!user) redirect(withOnboardingIntent(loginHref(next), query.intent))

  if (ADMIN_EMAILS.includes((user.email ?? "").toLowerCase())) {
    redirect("/admin")
  }

  const profile = await readSetup(user.id)
  if (!profile) {
    const { error } = await onboardingDb().from("profiles").upsert({
      id: user.id, email: user.email, profile_completed: false, user_roles: [],
    }, { onConflict: "id", ignoreDuplicates: true })
    if (error) redirect(withOnboardingIntent(loginHref(next) + (next ? "&" : "?") + "error=profile_setup_failed", query.intent))
  }
  const destination = setupDestination(profile)
  if (destination === "/contact") redirect(destination)
  const journey = journeyFromIntent(query.intent, next)
  after(async () => { await recordActivation(user.id, journey, "signed_in").catch(() => false) })
  redirect(next || (destination.startsWith("/dashboard") ? destination : withOnboardingIntent("/dashboard", query.intent)))
}
