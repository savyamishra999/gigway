import { applicationViewer, uuid } from "@/lib/marketplace/applications"

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return Response.json({ error: "Invalid origin." }, { status: 403 })
  const viewer = await applicationViewer()
  if (!viewer) return Response.json({ error: "Sign in to continue." }, { status: 401 })
  const body = await request.json().catch(() => null)
  if (!uuid(body?.application)) return Response.json({ error: "Invalid application." }, { status: 400 })
  const { data, error } = await viewer.db.rpc("marketplace_unlock_applicant", { p_owner: viewer.user.id, p_application: body.application })
  if (error) return Response.json({ error: "Contact unlock failed." }, { status: 503 })
  if (!data) return Response.json({ error: "No unlocks available or applicant consent is missing." }, { status: 409 })
  return Response.json({ mobile: data }, { headers: { "Cache-Control": "private, no-store" } })
}
