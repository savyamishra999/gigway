import { applicationViewer, uuid } from "@/lib/marketplace/applications"

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ error: "Invalid request origin." }, { status: 403 })
  }
  const viewer = await applicationViewer()
  if (!viewer) return Response.json({ error: "Sign in to continue." }, { status: 401 })
  const body = await request.json().catch(() => null)
  if (!uuid(body?.candidate)) return Response.json({ error: "Invalid candidate." }, { status: 400 })
  const { data, error } = await viewer.db.rpc("marketplace_unlock_direct_contact", {
    p_owner: viewer.user.id, p_candidate: body.candidate,
  })
  if (error) return Response.json({ error: "Contact unlock failed. Please try again." }, { status: 503 })
  if (!data) return Response.json({ error: "This contact is unavailable or you have no unused credits." }, { status: 409 })
  return Response.json({ mobile: data }, { headers: { "Cache-Control": "private, no-store" } })
}
