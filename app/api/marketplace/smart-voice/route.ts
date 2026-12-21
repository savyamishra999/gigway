import { applicationViewer, uuid } from "@/lib/marketplace/applications"
import { hasMarketplaceBasics } from "@/lib/onboarding/server"

const bucket = "smart-card-voice"
const maxBytes = 960044
const headers = { "Cache-Control": "private, no-store" }
const table = "marketplace_smart_card_voice"

export async function GET(request: Request) {
  const owner = new URL(request.url).searchParams.get("owner")
  const viewer = await applicationViewer()
  if (!viewer || !uuid(owner)) return new Response(null, { status: 404, headers })
  const isOwner = owner === viewer.user.id
  if (!isOwner && (!viewer.profile.unlocked_roles.includes("employer") || !hasMarketplaceBasics(viewer.profile))) {
    return new Response(null, { status: 404, headers })
  }
  if (!isOwner) {
    const { data } = await viewer.db.from("profiles").select("id").eq("id", owner).eq("is_banned", false)
      .eq("allow_recruiter_unlock", true).not("direct_contact_consent_at", "is", null).maybeSingle()
    if (!data) return new Response(null, { status: 404, headers })
  }
  let query = viewer.db.from(table).select("storage_path").eq("owner_id", owner)
  if (!isOwner) query = query.eq("share_with_employers", true)
  const { data } = await query.maybeSingle()
  if (!data) return new Response(null, { status: 404, headers })
  const audio = await viewer.db.storage.from(bucket).createSignedUrl(data.storage_path, 45)
  return audio.data ? new Response(null, { status: 303, headers: { ...headers, Location: audio.data.signedUrl } })
    : new Response(null, { status: 503, headers })
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return new Response(null, { status: 403 })
  const viewer = await applicationViewer()
  if (!viewer || !hasMarketplaceBasics(viewer.profile) ||
      !viewer.profile.unlocked_roles.some((role: string) => ["job_seeker", "intern", "freelancer"].includes(role))) {
    return new Response(null, { status: 403 })
  }
  if (Number(request.headers.get("content-length")) > maxBytes + 8192) return new Response(null, { status: 413 })
  const form = await request.formData().catch(() => null)
  const storage = viewer.db.storage.from(bucket)
  const owner = viewer.user.id
  const old = await viewer.db.from(table).select("storage_path").eq("owner_id", owner).maybeSingle()
  if (old.error) return new Response(null, { status: 503 })
  if (form?.get("remove") === "true") {
    const deleted = await viewer.db.from(table).delete().eq("owner_id", owner).select("storage_path").maybeSingle()
    if (deleted.error) return new Response(null, { status: 503 })
    if (deleted.data) await storage.remove([deleted.data.storage_path])
    return Response.json({ saved: false })
  }
  const audio = form?.get("audio")
  if (!audio && old.data && form?.has("share")) {
    const updated = await viewer.db.from(table).update({ share_with_employers: form.get("share") === "true" })
      .eq("owner_id", owner).eq("storage_path", old.data.storage_path).select("owner_id").maybeSingle()
    return updated.data ? Response.json({ saved: true }) : new Response(null, { status: 409 })
  }
  if (!(audio instanceof File) || audio.size <= 44 || audio.size > maxBytes || audio.type !== "audio/wav") {
    return Response.json({ error: "Record a voice introduction up to 30 seconds." }, { status: 400 })
  }
  const bytes = Buffer.from(await audio.arrayBuffer())
  const duration = (bytes.length - 44) / 32000
  if (bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 16) !== "WAVEfmt " ||
      bytes.readUInt32LE(4) !== bytes.length - 8 || bytes.readUInt32LE(16) !== 16 ||
      bytes.readUInt16LE(20) !== 1 || bytes.readUInt16LE(22) !== 1 ||
      bytes.readUInt32LE(24) !== 16000 || bytes.readUInt32LE(28) !== 32000 ||
      bytes.readUInt16LE(32) !== 2 || bytes.readUInt16LE(34) !== 16 ||
      bytes.toString("ascii", 36, 40) !== "data" || bytes.readUInt32LE(40) !== bytes.length - 44 || bytes.length % 2) {
    return Response.json({ error: "This recording is not a valid voice intro." }, { status: 400 })
  }
  const path = owner + "/" + crypto.randomUUID() + ".wav"
  const uploaded = await storage.upload(path, audio, { contentType: audio.type })
  if (uploaded.error) return new Response(null, { status: 503 })
  const stored = await viewer.db.from(table).upsert({
    owner_id: owner, storage_path: path, duration_seconds: duration, share_with_employers: form?.get("share") === "true",
  })
  if (stored.error) return new Response(null, { status: 503 })
  if (old.data) await storage.remove([old.data.storage_path])
  return Response.json({ saved: true })
}
