import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { getUsageLimit, limitResponse } from "@/lib/billing/limits"
import { canPostAsOrganization } from "@/lib/social/server"
import { applicationViewer } from "@/lib/marketplace/applications"
import { ensureActionContact } from "@/lib/marketplace/action-contact"
import { indiaLocation } from "@/lib/marketplace/india-location"

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid origin." }, { status: 403 })
  const viewer = await applicationViewer()
  if (!viewer) return NextResponse.json({ error: "Sign in to post a project." }, { status: 401 })
  const body = await request.json().catch(() => null)
  const location = indiaLocation(body?.state, body?.district)
  const budget = Number(body?.budget)
  if (typeof body?.title !== "string" || !body.title.trim() || body.title.length > 120 || !location || !Number.isFinite(budget) || budget <= 0) {
    return NextResponse.json({ error: "Enter a project title, district, and budget." }, { status: 400 })
  }
  const { db, user } = viewer
  const usage = await getUsageLimit(await createClient(), user.id, "projects")
  if (!usage.allowed) return NextResponse.json(limitResponse(usage), { status: 403 })
  const contact = await ensureActionContact(viewer, { mobile: body.mobile, state: location.state, district: location.district })
  if (!contact.ok) return NextResponse.json({ error: contact.error }, { status: contact.status })
  let organizationId: string | null = null
  if (typeof body.organizationId === "string" && body.organizationId) {
    const access = await canPostAsOrganization(user.id, body.organizationId)
    if (!access.allowed) return NextResponse.json({ error: "Only organization owners and admins can post projects for this entity." }, { status: 403 })
    organizationId = body.organizationId
  }
  const { data, error } = await db.from("projects").insert({
    client_id: user.id, organization_id: organizationId, title: body.title.trim(),
    description: typeof body.description === "string" ? body.description.trim() : "", category: body.category || "other",
    project_type: body.project_type === "hourly" ? "hourly" : "fixed", budget, deadline: body.deadline || null,
    skills_required: Array.isArray(body.skills_required) ? body.skills_required : [], status: "open",
    target_state: location.state, target_district: location.district, work_mode: body.work_mode === "local" ? "local" : "online",
  }).select("id").single()
  if (error) return NextResponse.json({ error: "Could not post the project. Check your details and try again." }, { status: 409 })
  return NextResponse.json({ success: true, project_id: data.id }, { status: 201 })
}
