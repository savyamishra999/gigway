import { applicationViewer, uuid } from "@/lib/marketplace/applications"

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return new Response(null, { status: 403 })
  const viewer = await applicationViewer()
  if (!viewer) return new Response(null, { status: 401 })
  const body = await request.json().catch(() => null)
  if (!uuid(body?.listing) || !["job","project"].includes(body.kind) || !Array.isArray(body.ids) || body.ids.length > 100 || !body.ids.every(uuid)) return new Response(null, { status: 400 })
  if (!body.ids.length) return new Response(null, { status: 204 })
  const job = body.kind === "job"
  const listing = await viewer.db.from(job ? "jobs" : "projects").select("id").eq("id", body.listing).eq("client_id", viewer.user.id).maybeSingle()
  if (!listing.data) return new Response(null, { status: 404 })
  const { error } = await viewer.db.from(job ? "job_applications" : "proposals").update({ viewed_at: new Date().toISOString() })
    .eq(job ? "job_id" : "project_id", body.listing).in("id", body.ids).is("viewed_at", null)
  return new Response(null, { status: error ? 503 : 204 })
}
