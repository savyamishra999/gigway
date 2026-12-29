import { applicationProfile } from "@/lib/onboarding/server"
import { ensureActionContact } from "@/lib/marketplace/action-contact"
import { applicationViewer, uuid } from "@/lib/marketplace/applications"
import { returningJobRef } from "@/lib/marketplace/returning-referral"
import { randomUUID } from "node:crypto"

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return Response.json({ error: "Invalid origin." }, { status: 403 })
  const viewer = await applicationViewer()
  if (!viewer) return Response.json({ error: "Sign in to apply." }, { status: 401 })
  if (Number(request.headers.get("content-length")) > 2_100_000) return Response.json({ error: "Audio intro is too large." }, { status: 413 })
  const form = await request.formData().catch(() => null)
  const job = form?.get("job"), audio = form?.get("audio")
  if (!uuid(job)) return Response.json({ error: "Invalid job." }, { status: 400 })
  const listing = await viewer.db.from("jobs").select("listing_type").eq("id", job).eq("status", "active").maybeSingle()
  if (listing.error) return Response.json({ error: "This listing could not be checked. Try again." }, { status: 503 })
  if (!listing.data) return Response.json({ error: "This listing is unavailable." }, { status: 404 })
  const contact = await ensureActionContact(viewer, { mobile: form?.get("mobile"), state: form?.get("state"), district: form?.get("district") })
  if (!contact.ok) return Response.json({ error: contact.error }, { status: contact.status })
  const { smart, legacy } = applicationProfile(viewer.profile, listing.data.listing_type === "internship")
  const referral = legacy && !smart ? form?.get("referral") || await returningJobRef(job) || null : null
  if (referral !== null && (typeof referral !== "string" || !/^[a-f0-9]{24}$/.test(referral))) return Response.json({ error: "Invalid referral link." }, { status: 400 })
  let path: string | null = null
  const storage = viewer.db.storage.from("marketplace-application-audio")
  if (audio instanceof File) {
    const type = audio.type.split(";")[0]
    const bytes = Buffer.from(await audio.slice(0,4).arrayBuffer())
    const webm = type === "audio/webm" && bytes.toString("hex") === "1a45dfa3"
    if (!webm || audio.size > 2_000_000) return Response.json({ error: "Record a short WebM audio intro." }, { status: 400 })
    path = viewer.user.id + "/" + randomUUID() + ".webm"
    const upload = await storage.upload(path, audio, { contentType: "audio/webm" })
    if (upload.error) return Response.json({ error: "Audio upload failed. Try again." }, { status: 503 })
  }
  const args = { p_owner: viewer.user.id, p_job: job, p_audio: path }
  const { data, error } = smart
    ? await viewer.db.rpc("marketplace_apply_with_smart_card", args)
    : legacy ? await viewer.db.rpc("marketplace_apply_with_referral", { ...args, p_slug: referral })
    : await viewer.db.rpc("marketplace_apply_quick", args)
  if (path && ((!error && !data) || error?.code === "23505" || error?.code === "PT402")) await storage.remove([path])
  if (error?.code === "PT402") return Response.json({ code: "extra_apply_required", error: "Extra apply credits required." }, { status: 402 })
  if (error?.code === "23505") return Response.json({ error: "You already applied." }, { status: 409 })
  if (error || !data) return Response.json({ error: "This listing is unavailable or your application profile is incomplete." }, { status: 409 })
  if (form?.get("share_mobile") === "yes") {
    await viewer.db.from("job_applications").update({ contact_share: true }).eq("id", data).eq("applicant_id", viewer.user.id)
  }
  return Response.json({ success: true }, { status: 201 })
}
