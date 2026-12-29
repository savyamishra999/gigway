import { applicationViewer } from "@/lib/marketplace/applications"
import { ensureActionContact } from "@/lib/marketplace/action-contact"
import { filterListings, listingLocation, parseListingFilter } from "@/lib/marketplace/filter"
import { opportunityFields } from "@/lib/marketplace/internships"
import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"
import { canPostAsOrganization } from "@/lib/social/server"

export async function GET(request: Request) {
  const supabase = await createClient()

  const { searchParams } = new URL(request.url)
  const category = searchParams.get("category")
  const job_type = searchParams.get("job_type")
  const search = searchParams.get("search")

  let query = supabase
    .from("jobs")
    .select("*, profiles:client_id(full_name, company, avatar_url)")
    .eq("status", "active")
    .order("created_at", { ascending: false })

  if (category) query = query.eq("category", category)
  if (job_type) query = query.eq("job_type", job_type)
  if (searchParams.has("type")) query = query.eq("listing_type", searchParams.get("type") === "internship" ? "internship" : "job")
  if (searchParams.has("mode")) query = filterListings(query, parseListingFilter(Object.fromEntries(searchParams)))

  const { data: jobs, error } = await query

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  let results = jobs || []

  if (search) {
    const s = search.toLowerCase()
    results = results.filter(
      (j: { title?: string; description?: string }) =>
        j.title?.toLowerCase().includes(s) ||
        j.description?.toLowerCase().includes(s)
    )
  }

  return NextResponse.json({ jobs: results })
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid origin." }, { status: 403 })
  const viewer = await applicationViewer()
  if (!viewer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const { user, db } = viewer
  const body = await request.json().catch(() => null)
  const geography = body && listingLocation(body)
  if (!geography) return NextResponse.json({ error: "Choose a work mode and select a state and district for local listings." }, { status: 400 })
  const opportunity = opportunityFields(body)
  if (!opportunity) return NextResponse.json({ error: "Choose valid internship stipend and duration details." }, { status: 400 })
  const { title, description, category, job_type, location, skills_required, company_name, salary_min, salary_max, experience_required, deadline } = body

  const salary = Number(salary_min ?? salary_max)
  if (typeof title !== "string" || !title.trim() || title.length > 120 ||
    (opportunity.listing_type === "job" && (!Number.isFinite(salary) || salary <= 0))) {
    return NextResponse.json({ error: "Enter a role title and salary." }, { status: 400 })
  }
  const contact = await ensureActionContact(viewer, { mobile: body.mobile, state: body.state ?? geography.target_state, district: body.district ?? geography.target_district })
  if (!contact.ok) return NextResponse.json({ error: contact.error }, { status: contact.status })

  const area = typeof body.target_area === "string" ? body.target_area.trim() : ""
  if (area.length > 100) return NextResponse.json({ error: "Keep the area under 101 characters." }, { status: 400 })

  let organizationId: string | null = null
  if (typeof body.organizationId === "string" && body.organizationId) {
    const access = await canPostAsOrganization(user.id, body.organizationId)
    if (!access.allowed) return NextResponse.json({ error: "Only organization owners and admins can post jobs for this entity." }, { status: 403 })
    organizationId = body.organizationId
  }
  const { data: job, error } = await db
    .from("jobs")
    .insert({
      poster_id: user.id,
      client_id: user.id,
      organization_id: organizationId,
      title,
      description: typeof description === "string" ? description.trim() : "",
      category: category || "Other",
      job_type: opportunity.listing_type === "internship" ? "internship" : job_type || "full-time",
      ...opportunity,
      ...geography,
      target_area: geography.work_mode === "local" ? area || null : null,
      hiring_commission: 0,
      company_name: company_name || null,
      location: geography.target_district ? geography.target_district + ", " + geography.target_state : location || null,
      salary_min: opportunity.listing_type === "job" && salary_min != null && Number.isFinite(Number(salary_min)) ? Number(salary_min) : null,
      salary_max: opportunity.listing_type === "job" && salary_max != null && Number.isFinite(Number(salary_max)) ? Number(salary_max) : null,
      skills_required: skills_required || [],
      experience_required: experience_required || null,
      deadline: deadline || null,
      status: "active",
    })
    .select("id,status")
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ success: true, job_id: job.id, payment_required: job.status === "draft" }, { status: 201 })
}
