import "server-only"
import { cookies } from "next/headers"
import { onboardingDb } from "@/lib/onboarding/server"
import { uuid } from "./applications"
import { offerSlug, partnerCookie, readPartnerRef } from "./partner-attribution"

export async function currentPartnerRef() {
  return readPartnerRef((await cookies()).get(partnerCookie)?.value)
}

export async function returningJobRef(id: string) {
  const stored = await currentPartnerRef()
  if (stored?.path !== "/jobs/" + id || !offerSlug(stored.ref)) return undefined
  const { data } = await onboardingDb().from("gig_partner_links").select("slug")
    .eq("slug", stored.ref).eq("item_type", "job").eq("item_id", id).maybeSingle()
  return data?.slug
}

export async function returningServiceOffer(id: string) {
  const stored = await currentPartnerRef()
  if (!offerSlug(stored?.ref)) return null
  const { data } = await onboardingDb().from("gig_partner_links").select("slug")
    .eq("slug", stored.ref).eq("item_type", "service").eq("item_id", id).maybeSingle()
  return data?.slug ?? null
}

export async function eligibleTalentPartner(ref: unknown, talent: string) {
  if (!uuid(ref) || ref === talent) return null
  const { data } = await onboardingDb().from("profiles").select("id").eq("id", ref)
    .eq("is_banned", false).contains("unlocked_roles", ["gig_partner"]).maybeSingle()
  return data?.id ?? null
}
