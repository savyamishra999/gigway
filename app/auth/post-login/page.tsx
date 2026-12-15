import { redirect } from "next/navigation"
import { readSetup, setupDestination } from "@/lib/onboarding/server"
import { getViewer } from "@/lib/auth/server"
import { safeReturnTo, loginHref } from "@/lib/auth/return-to"
import { withOpportunity } from "@/lib/onboarding/opportunity-return"

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || "tellitorg1@gmail.com")
  .split(",").map(e => e.trim().toLowerCase())

export default async function PostLoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const requested = safeReturnTo((await searchParams).next, "")
  const next = /^\/(?:home|dashboard)?(?:[?#]|$)/.test(requested) ? "" : requested
  const user = await getViewer()

  if (!user) redirect(loginHref(next))

  if (ADMIN_EMAILS.includes((user.email ?? "").toLowerCase())) {
    redirect("/admin")
  }

  const destination = setupDestination(await readSetup(user.id))
  redirect(destination.startsWith("/onboarding") ? withOpportunity(destination, next) : next || destination)
}
