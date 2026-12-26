import { withOnboardingIntent } from "@/lib/onboarding/entry"
import { getViewer } from "@/lib/auth/server"
import { checkUsernameClaim } from "@/lib/identity/username-server"
import { onboardingDb, readSetup, setupDestination } from "@/lib/onboarding/server"
import { categories, dashboard, employerIndustries, employerTeamSizes, employerTypes, isDirectRole, isRole, rolesForTrack, smartQualifications, smartExperience, workModes } from "@/lib/onboarding/roles"
import { randomBytes } from "node:crypto"
import { indiaLocation } from "@/lib/marketplace/india-location"
import { opportunityReturn, withOpportunity } from "@/lib/onboarding/opportunity-return"

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "no-store" } })

export async function GET() {
  const user = await getViewer()
  if (!user) return json({}, 401)
  const profile = await readSetup(user.id)
  return json({ active: profile?.active_role, roles: profile?.unlocked_roles ?? [], track: profile?.account_track, allowed: rolesForTrack(profile?.account_track), city: profile?.city ?? "", home_state: profile?.home_state, home_district: profile?.home_district })
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return json({ error: "Invalid request origin." }, 403)
  if (Number(request.headers.get("content-length")) > 4_000_000) return json({ error: "Uploads must total less than 4 MB." }, 413)
  const [user, form] = await Promise.all([getViewer(), request.formData().catch(() => null)])
  if (!user) return json({ error: "Please sign in again." }, 401)
  if (!form) return json({ error: "Invalid form." }, 400)
  const value = (key: string) => {
    const field = form.get(key)
    return typeof field === "string" ? field.trim() : ""
  }
  const profile = await readSetup(user.id)
  if (!profile || profile.is_banned) return json({ error: "Your profile is unavailable. Contact support." }, 403)
  const db = onboardingDb()
  const operation = value("operation")
  const next = opportunityReturn(value("next"))
  if (operation === "location") {
    const mobile = value("mobile_number")
    const location = indiaLocation(value("state"), value("district"))
    if (!/^[0-9]{10}$/.test(mobile) || !location) return json({ error: "Enter a 10-digit mobile number and choose a district." }, 400)
    const { data, error } = await db.from("profiles")
      .update({ mobile_number: mobile, city: location.district, home_state: location.state, home_district: location.district })
      .eq("id", user.id).eq("is_banned", false).select("id").maybeSingle()
    if (error?.code === "23505") return json({ error: "This mobile number is already linked to another account." }, 409)
    return error || !data ? json({ error: "Account details could not be saved." }, 503) : json({ success: true })
  }
  if (operation === "profile") {
    const name = value("full_name"), mobile = value("mobile_number"), email = profile.contact_email || user.email || ""
    const location = indiaLocation(value("state"), value("district"))
    if (!name || name.length > 100 || !/^[0-9]{10}$/.test(mobile) || !location ||
      (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))) return json({ error: "Enter your name, 10-digit mobile number, state and district." }, 400)
    const avatar = value("avatar_url")
    if (avatar) {
      const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "")
      const prefix = base && `${base}/storage/v1/object/public/avatars/${user.id}/avatars/`
      if (!prefix || !avatar.startsWith(prefix) || !/^(?:google-)?[a-f0-9-]{36}\.(jpg|png|webp)$/.test(avatar.slice(prefix.length))) {
        return json({ error: "Choose a profile photo using the uploader and try again." }, 400)
      }
    }
    let username = profile.username
    if (!username) {
      const requestedUsername = value("username")
      const generatedUsername = requestedUsername || "member" + randomBytes(10).toString("hex")
      const claim = await checkUsernameClaim(generatedUsername, { table: "profiles", id: user.id })
      if (claim.error) return json({ error: requestedUsername ? claim.error : "Could not set up your profile username. Please try again." }, claim.status)
      username = claim.username
    }
    let update = db.from("profiles").update({
      full_name: name, mobile_number: mobile, city: location.district, home_state: location.state,
      home_district: location.district, contact_email: email || null, username,
      ...(form.has("avatar_url") ? { avatar_url: avatar || null } : {}),
    })
      .eq("id", user.id).eq("is_banned", false)
    if (!profile.username) update = update.is("username", null)
    const { data, error } = await update.select("id").maybeSingle()
    if (error?.code === "23505" && error.message.includes("mobile")) return json({ error: "This mobile number is already linked to another account." }, 409)
    if (error?.code === "23505") return json({ error: "That username may already be taken. Try another one." }, 409)
    if (error || !data) return json({ error: "Profile could not be saved. Reload and try again." }, 409)
    const destination = setupDestination({ ...profile, username, mobile_number: mobile, home_state: location.state, home_district: location.district })
    return json({ next: destination.startsWith("/onboarding")
      ? withOnboardingIntent(withOpportunity(destination, next), value("intent"))
      : next || destination })
  }

  const role = value("role")
  if (!isRole(role) || !["start", "setup", "switch"].includes(operation)) return json({ error: "Choose a valid role." }, 400)
  if (!profile.mobile_number || !profile.home_state || !profile.home_district) return json({ error: "Complete your contact profile first." }, 409)
  if (!isDirectRole(role)) return json({ error: "This role is archived." }, 403)
  if (!rolesForTrack(profile.account_track).includes(role)) return json({ error: "This role belongs to a different account track." }, 403)
  if (profile.city == null) {
    const { error } = await db.from("profiles").update({ city: profile.home_district })
      .eq("id", user.id).eq("is_banned", false).is("city", null)
    if (error) return json({ error: "Could not update your saved location. Try again." }, 503)
  }
  const complete = async (metadata: Record<string, unknown> | null) => {
    const { data, error } = await db.rpc("marketplace_set_role", { p_owner: user.id, p_role: role, p_data: metadata })
    return !error && data === true
  }
  const unlocked = profile.unlocked_roles.includes(role)
  const pending = profile.role_metadata?.[role]?.setup_pending === true
  const roleDashboard = dashboard(role)
  const opportunity = next && ((role === "job_seeker" || role === "intern") && next.startsWith("/jobs/") ||
    role === "employer" && (next.startsWith("/candidate-pitch/") || next.startsWith("/talent/"))) ? next : ""
  if (operation === "start" || operation === "switch") {
    if (!unlocked && operation === "switch") return json({ error: "This role is unavailable." }, 409)
    if (!unlocked || pending) {
      const snapshot = profile.role_metadata ?? {}
      if (!unlocked && snapshot.onboarding_draft_role !== role) {
        const { data, error } = await db.from("profiles").update({ role_metadata: { ...snapshot, onboarding_draft_role: role } })
          .eq("id", user.id).eq("is_banned", false).eq("role_metadata", JSON.stringify(snapshot)).select("id").maybeSingle()
        if (error || !data) return json({ error: "Could not save this role choice. Please try again." }, 409)
      }
      return json({ next: withOpportunity("/onboarding/setup/" + role, opportunity) })
    }
    if (!await complete(null)) return json({ error: "This role is unavailable." }, 409)
    return json({ next: opportunity || roleDashboard })
  }
  const smartRole = role === "freelancer" || role === "job_seeker" || role === "intern"
  if (unlocked && !pending && !smartRole) return json({ error: "This role is already set up. Use Switch Role." }, 409)

  let metadata: Record<string, unknown>
  const validText = (s: string) => s.length > 0 && s.length <= 100
  const invalid = () => json({ error: "Check the required role details and try again." }, 400)
  const qualification = value("qualification"), experience = value("experience"), amountText = value("amount")
  const amount = Number(amountText)
  const skills = [...new Set(value("skills").split(",").map(skill => skill.trim()).filter(Boolean))]
  const college = value("college")
  if (smartRole && (!smartQualifications.includes(qualification) || !smartExperience.includes(experience) ||
    skills.length < 3 || skills.length > 5 || !skills.every(validText) || !amountText || !Number.isSafeInteger(amount) ||
    amount < (role === "freelancer" ? 1 : 0) || amount > 10_000_000 ||
    (role === "intern" && !validText(college)))) return invalid()
  const smartCard = { qualification, experience, skills, amount, ...(role === "intern" ? { college } : {}) }
  if (role === "employer") {
    const entity = value("entity"), business = value("business"), sector = value("industry")
    const industry = sector === "Other" ? value("custom_industry") : sector
    const teamSize = value("team_size")
    const location = indiaLocation(value("employer_state"), value("employer_district"))
    if (!employerTypes.includes(entity) || !employerIndustries.includes(sector) || !validText(industry) || !location ||
      (entity !== "Individual" && (!validText(business) || !employerTeamSizes.includes(teamSize)))) return invalid()
    metadata = { entity, business, industry, team_size: teamSize, ...location }
  } else if (role === "freelancer") {
    const selectedCategory = value("category"), mode = value("mode")
    const category = selectedCategory === "Other" ? value("custom_category") : selectedCategory
    const location = indiaLocation(value("preferred_state"), value("preferred_district"))
    if (selectedCategory === "Other" && !validText(category)) return json({ error: "Enter a primary category of up to 100 characters." }, 400)
    if (!location || !categories.includes(selectedCategory) || !workModes.includes(mode)) return invalid()
    metadata = { category, mode, rate: amount, skills, ...location, smart_card: smartCard }
  } else {
    metadata = { smart_card: smartCard, ...(role === "intern" ? { candidate_type: "internship" } : {}) }
  }
  const savePending = async () => {
    // Compare the snapshot so simultaneous onboarding or profile edits cannot be overwritten.
    const snapshot = profile.role_metadata ?? {}
    const { setup_pending: _pending, ...existingDetails } = snapshot[role] ?? {}
    const { data, error } = await db.from("profiles").update({
      role_metadata: { ...snapshot, [role]: { ...existingDetails, ...metadata } },
    }).eq("id", user.id).eq("is_banned", false).contains("unlocked_roles", [role])
      .eq("role_metadata", JSON.stringify(snapshot)).select("id").maybeSingle()
    return !error && Boolean(data)
  }
  if (!(unlocked ? await savePending() : await complete(metadata))) {
    // A network failure can hide a committed write. Retain private files in that case.
    return json({ error: "Role save could not be confirmed. Reload before retrying." }, 503)
  }
  if (unlocked && profile.active_role !== role && !await complete(null)) {
    return json({ error: "Role details were saved. Switch to this role to open its dashboard." }, 503)
  }
  if (smartRole && value("publish_skills") === "yes" && !profile.skills?.length) {
    const { error } = await db.from("profiles").update({ skills }).eq("id", user.id).eq("is_banned", false)
      .or("skills.is.null,skills.eq.{}")
    if (error) return json({ error: "Your Smart Card was saved. Public skills could not be copied. Try again or use Edit Profile." }, 503)
  }
  return json({ next: opportunity || roleDashboard + (role === "employer" && metadata.entity === "Individual" ? "?post=1" : "") })
}
