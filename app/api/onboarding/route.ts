import { getViewer } from "@/lib/auth/server"
import { checkUsernameClaim } from "@/lib/identity/username-server"
import { onboardingDb, readSetup } from "@/lib/onboarding/server"
import { categories, channels, dashboard, isRole, jobSeekerCategories, workModes } from "@/lib/onboarding/roles"
import { randomBytes, randomUUID } from "node:crypto"
import { indiaLocation } from "@/lib/marketplace/india-location"
import { opportunityReturn, withOpportunity } from "@/lib/onboarding/opportunity-return"
import { isCandidateType, qualifications } from "@/lib/marketplace/candidate-terms"

const bucket = "marketplace-onboarding"
const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "no-store" } })

export async function GET() {
  const user = await getViewer()
  if (!user) return json({}, 401)
  const profile = await readSetup(user.id)
  return json({ active: profile?.active_role, roles: profile?.unlocked_roles ?? [], city: profile?.city ?? "", home_state: profile?.home_state, home_district: profile?.home_district })
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return json({ error: "Invalid request origin." }, 403)
  const user = await getViewer()
  if (!user) return json({ error: "Please sign in again." }, 401)
  if (Number(request.headers.get("content-length")) > 4_000_000) return json({ error: "Uploads must total less than 4 MB." }, 413)
  const form = await request.formData().catch(() => null)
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
  if (operation === "profile") {
    const name = value("full_name"), mobile = value("mobile_number"), email = value("contact_email")
    const location = indiaLocation(value("state"), value("district"))
    if (!name || name.length > 100 || !/^[0-9]{10}$/.test(mobile) || !location ||
      email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter your name, 10-digit mobile number, email, state and district." }, 400)
    const avatar = value("avatar_url")
    if (avatar) {
      const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "")
      const prefix = base && `${base}/storage/v1/object/public/avatars/${user.id}/avatars/`
      if (!prefix || !avatar.startsWith(prefix) || !/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(avatar.slice(prefix.length))) {
        return json({ error: "Choose a profile photo using the uploader and try again." }, 400)
      }
    }
    let username = profile.username
    if (!username) {
      const generatedUsername = "member" + randomBytes(10).toString("hex")
      const claim = await checkUsernameClaim(generatedUsername, { table: "profiles", id: user.id })
      if (claim.error) return json({ error: "Could not set up your profile username. Please try again." }, claim.status)
      username = claim.username
    }
    let update = db.from("profiles").update({
      full_name: name, mobile_number: mobile, city: location.district, home_state: location.state,
      home_district: location.district, contact_email: email, username,
      ...(form.has("avatar_url") ? { avatar_url: avatar || null } : {}),
    })
      .eq("id", user.id).eq("is_banned", false)
    if (!profile.username) update = update.is("username", null)
    const { data, error } = await update.select("id").maybeSingle()
    if (error || !data) return json({ error: "Profile could not be saved. Reload and try again." }, 409)
    return json({ next: withOpportunity("/onboarding/select-role", next) })
  }

  const role = value("role")
  if (!isRole(role) || !["start", "setup", "switch"].includes(operation)) return json({ error: "Choose a valid role." }, 400)
  if (!profile.mobile_number || !profile.city) return json({ error: "Complete your contact profile first." }, 409)
  const complete = async (metadata: Record<string, unknown> | null) => {
    const { data, error } = await db.rpc("marketplace_set_role", { p_owner: user.id, p_role: role, p_data: metadata })
    return !error && data === true
  }
  const unlocked = profile.unlocked_roles.includes(role)
  const pending = profile.role_metadata?.[role]?.setup_pending === true
  const roleDashboard = dashboard(role)
  const opportunity = next && (role === "job_seeker" && next.startsWith("/jobs/") ||
    role === "employer" && (next.startsWith("/candidate-pitch/") || next.startsWith("/talent/"))) ? next : ""
  if (operation === "start") {
    if (!await complete(unlocked ? null : { setup_pending: true })) return json({ error: "Could not open this dashboard. Please try again." }, 409)
    return json({ next: unlocked && !pending && opportunity ? opportunity : withOpportunity(roleDashboard, opportunity) })
  }
  if (operation === "switch") {
    if (!profile.unlocked_roles.includes(role) || !await complete(null)) return json({ error: "This role is unavailable." }, 409)
    return json({ next: next && (role === "job_seeker" && next.startsWith("/jobs/") || role === "employer" && (next.startsWith("/candidate-pitch/") || next.startsWith("/talent/"))) ? next : dashboard(role) })
  }
  if (unlocked && !pending) return json({ error: "This role is already set up. Use Switch Role." }, 409)

  let metadata: Record<string, unknown>
  const validText = (s: string) => s.length > 0 && s.length <= 100
  const invalid = () => json({ error: "Check the required role details and try again." }, 400)
  const uploaded: string[] = []
  if (role === "employer") {
    const entity = value("entity"), business = value("business"), industry = value("industry")
    if (!["Company", "Individual"].includes(entity) || business.length > 100 || (entity === "Company" && !business) || !validText(industry)) return invalid()
    metadata = { entity, business, industry }
  } else if (role === "freelancer") {
    const selectedCategory = value("category"), mode = value("mode"), rate = Number(value("rate"))
    const category = selectedCategory === "Other" ? value("custom_category") : selectedCategory
    const location = indiaLocation(value("preferred_state"), value("preferred_district"))
    const skills = [...new Set(value("skills").split(",").map(skill => skill.trim()).filter(Boolean))]
    if (selectedCategory === "Other" && !validText(category)) return json({ error: "Enter a primary category of up to 100 characters." }, 400)
    if (!location || !categories.includes(selectedCategory) || !workModes.includes(mode) || !skills.length || skills.length > 5 || !skills.every(validText) || !Number.isSafeInteger(rate) || rate < 1 || rate > 10_000_000) return invalid()
    metadata = { category, mode, rate, skills, ...location }
  } else if (role === "consultant") {
    const agency = value("agency"), specialization = value("specialization"), teamSize = Number(value("team_size"))
    if (!validText(agency) || !workModes.includes(specialization) || !Number.isInteger(teamSize) || teamSize < 1 || teamSize > 10000) return invalid()
    metadata = { agency, specialization, teamSize }
  } else if (role === "gig_partner") {
    const promotion = [...new Set(form.getAll("channels"))]
    if (!promotion.length || !promotion.every(item => typeof item === "string" && channels.includes(item))) return invalid()
    metadata = { channels: promotion }
  } else {
    const preference = value("preference"), selectedCategory = value("category")
    const category = selectedCategory === "Other" ? value("custom_category") : selectedCategory
    const highest_qualification = value("highest_qualification"), candidate_type = value("candidate_type")
    const location = indiaLocation(value("preferred_state"), value("preferred_district"))
    if (selectedCategory === "Other" && !validText(category)) return json({ error: "Enter a job category of up to 100 characters." }, 400)
    if (!location || !workModes.includes(preference) || !jobSeekerCategories.includes(selectedCategory) ||
      !qualifications.includes(highest_qualification) || !isCandidateType(candidate_type)) return invalid()
    const resume = form.get("resume"), audio = form.get("audio")
    if (!(resume instanceof File) || resume.size > 3_000_000 || resume.type !== "application/pdf" || await resume.slice(0, 5).text() !== "%PDF-") {
      return json({ error: "Upload a PDF resume of up to 3 MB." }, 400)
    }
    const hasAudio = audio instanceof File && audio.size > 0
    if (hasAudio && (resume.size + audio.size > 3_900_000 || !validWav(Buffer.from(await audio.arrayBuffer())))) {
      return json({ error: "Upload a PCM WAV intro up to 30 seconds. Both files together must be under 3.9 MB." }, 400)
    }
    const upload = async (file: File, extension: string, contentType: string) => {
      const path = user.id + "/" + randomUUID() + "." + extension
      const { error } = await db.storage.from(bucket).upload(path, file, { contentType })
      if (error) throw new Error("Upload failed")
      uploaded.push(path)
      return path
    }
    try {
      const resumePath = await upload(resume, "pdf", "application/pdf")
      const audioPath = hasAudio ? await upload(audio, "wav", "audio/wav") : null
      metadata = { preference, city: location.district, ...location, category, resumePath, audioPath, highest_qualification, candidate_type }
    } catch {
      if (uploaded.length) await db.storage.from(bucket).remove(uploaded)
      return json({ error: "Upload failed. Please try again." }, 503)
    }
  }
  const savePending = async () => {
    // Compare the snapshot so simultaneous onboarding or profile edits cannot be overwritten.
    const snapshot = profile.role_metadata
    const { setup_pending: _pending, ...existingDetails } = snapshot[role]
    const { data, error } = await db.from("profiles").update({
      role_metadata: { ...snapshot, [role]: { ...existingDetails, ...metadata } },
    }).eq("id", user.id).eq("is_banned", false).contains("unlocked_roles", [role])
      .eq("role_metadata", JSON.stringify(snapshot)).select("id").maybeSingle()
    return !error && Boolean(data)
  }
  if (!(pending ? await savePending() : await complete(metadata))) {
    // A network failure can hide a committed write. Retain private files in that case.
    return json({ error: "Role save could not be confirmed. Reload before retrying." }, 503)
  }
  return json({ next: opportunity || roleDashboard + (role === "employer" ? "?post=1" : "") })
}

function validWav(file: Buffer) {
  if (file.length < 44 || file.toString("ascii", 0, 4) !== "RIFF" || file.toString("ascii", 8, 12) !== "WAVE" || file.readUInt32LE(4) !== file.length - 8) return false
  let bytesPerSecond = 0, data = 0
  for (let offset = 12; offset + 8 <= file.length;) {
    const size = file.readUInt32LE(offset + 4), start = offset + 8
    if (start + size > file.length) return false
    const chunk = file.toString("ascii", offset, offset + 4)
    if (chunk === "fmt " && size >= 16) {
      const count = file.readUInt16LE(start + 2), rate = file.readUInt32LE(start + 4), bits = file.readUInt16LE(start + 14)
      if (file.readUInt16LE(start) !== 1 || ![1, 2].includes(count) || rate < 8000 || rate > 96000 || ![8, 16, 24, 32].includes(bits)) return false
      bytesPerSecond = rate * count * bits / 8
    }
    if (chunk === "data") data += size
    offset = start + size + (size % 2)
  }
  return bytesPerSecond > 0 && data > 0 && data <= 30 * bytesPerSecond
}
