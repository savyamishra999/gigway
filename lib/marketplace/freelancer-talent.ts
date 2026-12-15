import "server-only"
import { indiaLocation } from "./india-location"
import { onboardingDb } from "@/lib/onboarding/server"

export const freelancerFields = "id,full_name,skills,home_district,home_state"

export function freelancerDirectory() {
  return onboardingDb().from("profiles").select(freelancerFields)
    .eq("allow_recruiter_unlock", true).eq("is_banned", false).contains("unlocked_roles", ["freelancer"])
}

export function maskedFreelancer(profile: { full_name: string | null; skills: string[] | null; home_district: string | null; home_state: string | null }) {
  const first = profile.full_name?.trim().split(/\s+/)[0] || ""
  const district = indiaLocation(profile.home_state, profile.home_district)
  return {
    firstName: /^[\p{L}\p{M}'-]{1,60}$/u.test(first) ? first : "Freelancer",
    skills: (profile.skills ?? []).filter(skill => /^[\p{L}\p{M}\p{N} ./&+#-]{1,60}$/u.test(skill)
      && (skill.match(/\d/g)?.length ?? 0) < 5 && !/www\./i.test(skill)).slice(0, 20),
    location: district ? district.district + ", " + district.state : "",
  }
}
