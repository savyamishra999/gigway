import { adminViewer } from "@/lib/admin/access"
import { uuid } from "@/lib/marketplace/applications"
import { onboardingDb } from "@/lib/onboarding/server"

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin || !await adminViewer()) {
    return Response.json({ error: "Forbidden." }, { status: 403 })
  }
  const body = await request.json().catch(() => null)
  if (!uuid(body?.userId) || (body.revoke !== undefined && typeof body.revoke !== "boolean")) {
    return Response.json({ error: "Invalid badge action." }, { status: 400 })
  }
  const revoke = body.revoke === true
  const db = onboardingDb()
  const update = revoke
    ? { is_verified: false, verification_status: "revoked", verified_at: null }
    : { is_verified: true, verification_status: "approved", verified_at: new Date().toISOString() }
  const { data, error } = await db.from("profiles").update(update).eq("id", body.userId)
    .or(revoke ? "is_verified.eq.true" : "is_verified.eq.false,is_verified.is.null").select("id").maybeSingle()
  if (error) return Response.json({ error: "Badge could not be updated." }, { status: 503 })
  if (!data) return Response.json({ error: "The badge state changed. Refresh the user list." }, { status: 409 })
  if (!revoke) {
    await db.from("notifications").insert({
      user_id: body.userId,
      type: "verification_approved",
      title: "Your profile is verified",
      body: "GigWay verified your profile. The blue badge is now visible.",
      is_read: false,
    }).then(() => null, () => null)
  }
  return Response.json({ success: true, verified: !revoke, status: update.verification_status })
}
