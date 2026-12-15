import { applicationViewer, uuid } from "@/lib/marketplace/applications"
import { readPitch } from "@/lib/marketplace/candidate-pitches"

export async function GET(request: Request, { params }: { params: Promise<{ candidate: string }> }) {
  const { candidate } = await params
  if (!uuid(candidate)) return new Response(null, { status: 404 })
  const viewer = await applicationViewer()
  if (!viewer) return new Response(null, { status: 401 })
  const slug = new URL(request.url).searchParams.get("pitch")
  const pitch = slug && viewer.profile.unlocked_roles.includes("employer") ? await readPitch(slug, candidate) : null
  const partnerPreview = !slug && viewer.user.id !== candidate && viewer.profile.unlocked_roles.includes("gig_partner")
  if (!partnerPreview && !pitch) return new Response(null, { status: 404 })
  const { db } = viewer
  const profileQuery = db.from("profiles").select("role_metadata")
    .eq("id", candidate).eq("is_banned", false).eq("allow_recruiter_unlock", true)
    .eq("candidate_pitch_voice", true).contains("unlocked_roles", ["job_seeker"])
  const { data } = await (pitch ? profileQuery.eq("candidate_pitch_consent_at", pitch.consentAt) : profileQuery.not("candidate_pitch_consent_at", "is", null)).maybeSingle()
  const path = data?.role_metadata?.job_seeker?.audioPath
  if (typeof path !== "string" || !path.startsWith(candidate + "/") || !path.endsWith(".wav")) return new Response(null, { status: 404 })
  const file = await db.storage.from("marketplace-onboarding").download(path)
  if (file.error || !file.data) return new Response(null, { status: 404 })
  return new Response(file.data, { headers: {
    "Content-Type": "audio/wav", "Content-Disposition": "inline",
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } })
}
