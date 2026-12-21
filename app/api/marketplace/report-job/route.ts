import { applicationViewer, uuid } from "@/lib/marketplace/applications"

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ error: "Invalid request origin." }, { status: 403 })
  }
  const viewer = await applicationViewer()
  if (!viewer) return Response.json({ error: "Sign in to report this listing." }, { status: 401 })
  const form = await request.formData().catch(() => null)
  const job = form?.get("job")
  if (!uuid(job)) return Response.json({ error: "Invalid listing." }, { status: 400 })
  const { data, error } = await viewer.db.rpc("marketplace_report_job", { p_reporter: viewer.user.id, p_job: job })
  if (error) return Response.json({ error: "Could not submit the report." }, { status: 503 })
  if (!data) return Response.json({ error: "Complete your basic profile and choose an active listing you do not own." }, { status: 409 })
  return Response.json({ message: "Spam report submitted." })
}
