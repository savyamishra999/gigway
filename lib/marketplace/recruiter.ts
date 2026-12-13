import "server-only"
import { onboardingDb } from "@/lib/onboarding/server"

export async function verifiedConsultant(id: string) {
  const db = onboardingDb()
  const [profile, review] = await Promise.all([
    db.from("profiles").select("is_banned,unlocked_roles,receive_cv_blasts,consultant_unlimited_until,city")
      .eq("id",id).maybeSingle(),
    db.from("utility_verifications").select("owner_id").eq("owner_id",id).eq("status","approved").maybeSingle(),
  ])
  if (!profile.data?.unlocked_roles.includes("consultant") || profile.data.is_banned || !review.data) return null
  const active = await db.from("utility_orders").select("id").eq("owner_id",id).eq("product","professional_verified")
    .eq("mode","live").eq("status","paid").gt("expires_at",new Date().toISOString()).limit(1).maybeSingle()
  return active.data ? profile.data : null
}

export async function consentedCandidate(id: string) {
  const { data } = await onboardingDb().from("profiles")
    .select("id,full_name,mobile_number,role_metadata,recruiter_consent_at")
    .eq("id",id).eq("allow_recruiter_unlock",true).eq("is_banned",false).maybeSingle()
  const resume = data?.role_metadata?.job_seeker?.resumePath
  return data && typeof resume === "string" && resume.startsWith(id+"/") ? { ...data,resume } : null
}

export async function canReadCandidate(consultant: string, candidate: string) {
  if (consultant === candidate) return false
  const access = await verifiedConsultant(consultant)
  if (!access) return false
  const owner = await consentedCandidate(candidate)
  if (!owner) return false
  const db = onboardingDb()
  const purchase = await db.from("marketplace_purchases").select("id").eq("owner_id",consultant).eq("target_id",candidate)
    .eq("product","contact").eq("status","paid").eq("mode","live").eq("consent_at",owner.recruiter_consent_at).limit(1).maybeSingle()
  return !!purchase.data || Date.parse(access.consultant_unlimited_until ?? "") > Date.now()
}
