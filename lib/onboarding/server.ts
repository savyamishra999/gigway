import "server-only"
import { cache } from "react"
import { createClient } from "@supabase/supabase-js"
import { redirect } from "next/navigation"
import { getViewer } from "@/lib/auth/server"
import { boundedFetch } from "@/lib/async"
import { loginHref } from "@/lib/auth/return-to"
import { dashboard, isDirectRole } from "./roles"

export const onboardingDb = cache(() => createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false }, global: { fetch: boundedFetch } },
))

export const readSetup = cache(async (id: string) => {
  const { data, error } = await onboardingDb().from("profiles")
    .select("full_name,username,avatar_url,tagline,bio,mobile_number,city,home_state,home_district,contact_email,role_metadata,active_role,unlocked_roles,onboarding_completed,is_banned")
    .eq("id", id).maybeSingle()
  if (error) throw new Error("Profile setup could not be loaded. Please try again.")
  return data
})

export function hasMarketplaceBasics(profile: Awaited<ReturnType<typeof readSetup>>) {
  return Boolean(profile && !profile.is_banned && profile.username && profile.mobile_number && profile.home_state && profile.home_district)
}

export function setupDestination(profile: Awaited<ReturnType<typeof readSetup>>) {
  if (!profile || !hasMarketplaceBasics(profile)) return "/onboarding/profile"
  if (!profile.onboarding_completed || !isDirectRole(profile.active_role) || !profile.unlocked_roles?.includes(profile.active_role)) return "/onboarding/select-role"
  return dashboard(profile.active_role)
}

export async function setupViewer() {
  const user = await getViewer()
  if (!user) redirect(loginHref())
  const profile = await readSetup(user.id)
  if (profile?.is_banned) redirect("/contact")
  return { user, profile }
}
