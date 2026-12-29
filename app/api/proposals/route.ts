import { applicationViewer, uuid } from "@/lib/marketplace/applications"
import { ensureActionContact } from "@/lib/marketplace/action-contact"
import { randomUUID } from "node:crypto"

export async function POST(request: Request) {
  const { origin } = new URL(request.url)
  if (request.headers.get("origin") !== origin) return Response.json({ error: "Invalid origin." }, { status: 403 })
  const viewer = await applicationViewer()
  if (!viewer) return Response.json({ error: "Sign in to apply." }, { status: 401 })
  if (Number(request.headers.get("content-length")) > 2_100_000) return Response.json({ error: "Audio intro is too large." }, { status: 413 })
  const form = await request.formData().catch(() => null)
  const project = form?.get("project")
  if (!uuid(project)) return Response.json({ error: "Invalid project." }, { status: 400 })
  const contact = await ensureActionContact(viewer, { mobile: form?.get("mobile"), state: form?.get("state"), district: form?.get("district") })
  if (!contact.ok) return Response.json({ error: contact.error }, { status: contact.status })
  const audio = form?.get("audio")
  const storage = viewer.db.storage.from("marketplace-application-audio")
  let path: string | null = null
  if (audio instanceof File) {
    const header = Buffer.from(await audio.slice(0, 4).arrayBuffer()).toString("hex")
    if (audio.type.split(";")[0] !== "audio/webm" || header !== "1a45dfa3" || audio.size > 2_000_000) {
      return Response.json({ error: "Record a short WebM audio intro." }, { status: 400 })
    }
    path = viewer.user.id + "/" + randomUUID() + ".webm"
    const uploaded = await storage.upload(path, audio, { contentType: "audio/webm" })
    if (uploaded.error) return Response.json({ error: "Audio upload failed. Try again." }, { status: 503 })
  }
  const { data, error } = await viewer.db.rpc("marketplace_apply_to_project", { p_owner: viewer.user.id, p_project: project, p_audio: path })
  if (path && ((!error && !data) || error?.code === "23505" || error?.code === "PT402")) await storage.remove([path])
  if (error?.code === "PT402") return Response.json({ code: "extra_apply_required", error: "Extra apply credits required." }, { status: 402 })
  if (error?.code === "23505") return Response.json({ error: "You already applied." }, { status: 409 })
  if (error || !data) return Response.json({ error: "This project is unavailable or the application could not be saved." }, { status: 409 })
  return Response.json({ success: true }, { status: 201 })
}
