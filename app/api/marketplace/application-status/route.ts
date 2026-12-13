import { applicationViewer, uuid } from "@/lib/marketplace/applications"
const statuses = ["applied", "viewed", "shortlisted", "interview", "joined", "rejected"]

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return Response.json({ error: "Invalid origin." }, { status: 403 })
  const viewer = await applicationViewer()
  if (!viewer) return Response.json({ error: "Sign in to continue." }, { status: 401 })
  const body = await request.json().catch(() => null)
  if (!uuid(body?.id) || !statuses.includes(body.status)) return Response.json({ error: "Invalid status." }, { status: 400 })
  const { data, error } = await viewer.db.rpc("marketplace_update_application", { p_owner: viewer.user.id, p_id: body.id, p_status: body.status })
  if (error || !data) return Response.json({ error: "Application unavailable." }, { status: 404 })
  return Response.json({ success: true })
}
