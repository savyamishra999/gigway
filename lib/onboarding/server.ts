import "server-only"
import { cache } from "react"
import { createClient } from "@supabase/supabase-js"
import { redirect } from "next/navigation"
import { getViewer } from "@/lib/auth/server"
import { boundedFetch } from "@/lib/async"
import { loginHref } from "@/lib/auth/return-to"
import { resolveRoles } from "@/lib/roles"
import { dashboard, isDirectRole, rolesForTrack } from "./roles"

export const onboardingDb = cache(() => createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false }, global: { fetch: boundedFetch } },
))

export const readSetup = cache(async (id: string) => {
  const { data, error } = await onboardingDb().from("profiles")
    .select("full_name,username,avatar_url,tagline,bio,skills,mobile_number,city,home_state,home_district,contact_email,role_metadata,active_role,unlocked_roles,onboarding_completed,is_banned,account_track,profile_completed,user_roles")
    .eq("id", id).maybeSingle()
  if (error) throw new Error("Profile setup could not be loaded. Please try again.")
  return data
})

export function hasMarketplaceBasics(profile: Awaited<ReturnType<typeof readSetup>>) {
  return Boolean(profile && !profile.is_banned && profile.username && profile.mobile_number && profile.home_state && profile.home_district)
}

export function applicationProfile(profile: Awaited<ReturnType<typeof readSetup>>, internship: boolean) {
  const metadata = profile?.role_metadata
  const roles = profile?.unlocked_roles ?? []
  const seeker = roles.includes("job_seeker")
  const ready = hasMarketplaceBasics(profile)
  return {
    smart: ready && Boolean((seeker && metadata?.job_seeker?.smart_card) ||
      (internship && roles.includes("intern") && metadata?.intern?.smart_card)),
    legacy: ready && seeker && typeof metadata?.job_seeker?.resumePath === "string" && Boolean(metadata.job_seeker.resumePath),
  }
}

export function pendingSetupRole(profile: Awaited<ReturnType<typeof readSetup>>) {
  const saved = profile?.role_metadata?.onboarding_draft_role
  const allowed = rolesForTrack(profile?.account_track)
  if (isDirectRole(saved) && allowed.includes(saved) && !profile?.unlocked_roles?.includes(saved)) return saved
  const current = profile?.active_role
  if (isDirectRole(current) && allowed.includes(current) && profile?.role_metadata?.[current]?.setup_pending === true) return current
}

export function setupDestination(profile: Awaited<ReturnType<typeof readSetup>>) {
  if (profile?.is_banned) return "/contact"
  const role = profile?.active_role
  if (profile?.onboarding_completed && isDirectRole(role) && profile.unlocked_roles?.includes(role) &&
    profile.role_metadata?.[role]?.setup_pending !== true) return dashboard(role)
  const pending = pendingSetupRole(profile)
  if (!pending && profile?.account_track === "legacy" && profile.profile_completed && profile.username && resolveRoles(profile).isConfigured) return "/dashboard"
  if (!hasMarketplaceBasics(profile)) return "/onboarding/profile"
  return pending ? "/onboarding/setup/" + pending : "/onboarding/select-role"
}

export async function setupViewer() {
  const user = await getViewer()
  if (!user) redirect(loginHref())
  const profile = await readSetup(user.id)
  if (profile?.is_banned) redirect("/contact")
  return { user, profile }
}
