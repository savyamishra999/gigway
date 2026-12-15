import "server-only"
import { onboardingDb } from "@/lib/onboarding/server"
import { uuid } from "./applications"
import { isPitchSlug } from "./candidate-terms"

export const maskedCandidateFields = "id,first_name,highest_qualification,candidate_type,skills,home_state,home_district,has_voice"

export async function readPitch(slug: string, candidate: string) {
  if (!isPitchSlug(slug) || !uuid(candidate)) return null
  const db = onboardingDb()
  const { data: link } = await db.from("marketplace_candidate_pitches").select("partner_id,consent_at")
    .eq("slug", slug).eq("candidate_id", candidate).maybeSingle()
  if (!link) return null
  const [profile, consent, partner] = await Promise.all([
    db.from("marketplace_pitch_directory").select(maskedCandidateFields).eq("id", candidate).maybeSingle(),
    db.from("profiles").select("id").eq("id", candidate).eq("candidate_pitch_consent_at", link.consent_at).maybeSingle(),
    db.from("profiles").select("id").eq("id", link.partner_id).eq("is_banned", false).contains("unlocked_roles", ["gig_partner"]).maybeSingle(),
  ])
  return profile.data && consent.data && partner.data ? { profile: profile.data, partnerId: link.partner_id, consentAt: link.consent_at } : null
}
