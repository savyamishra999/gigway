import { applicationViewer, uuid } from "@/lib/marketplace/applications"

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const viewer = await applicationViewer()
  if (!viewer || !uuid(id)) return new Response(null, { status: 404 })
  const { db, user } = viewer
  const { data: proposal } = await db.from("proposals").select("project_id,freelancer_id").eq("id", id).maybeSingle()
  if (!proposal) return new Response(null, { status: 404 })
  if (proposal.freelancer_id !== user.id) {
    const { data: owner } = await db.from("projects").select("id").eq("id", proposal.project_id).eq("client_id", user.id).maybeSingle()
    if (!owner) return new Response(null, { status: 404 })
  }
  const { data: file } = await db.from("marketplace_project_application_audio").select("storage_path").eq("application_id", id).maybeSingle()
  if (!file?.storage_path.startsWith(proposal.freelancer_id + "/")) return new Response(null, { status: 404 })
  const { data: blob } = await db.storage.from("marketplace-application-audio").download(file.storage_path)
  if (!blob) return new Response(null, { status: 404 })
  return new Response(blob, { headers: { "Content-Type": "audio/webm", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } })
}
