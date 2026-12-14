import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { canManageJob } from "@/lib/jobs/server"
import { listingLocation } from "@/lib/marketplace/filter"
import { opportunityFields } from "@/lib/marketplace/internships"

const editable = ["title", "description", "company_name", "location", "job_type", "salary_min", "salary_max", "skills_required", "category", "experience_required", "deadline"] as const

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const db = await createClient(); const { data: { user } } = await db.auth.getUser(); if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params; const { data: job } = await db.from("jobs").select("id,client_id,poster_id,organization_id").eq("id", id).maybeSingle(); if (!job || !(await canManageJob(user.id, job))) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  return NextResponse.json({ allowed: true })
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const db = await createClient(); const { data: { user } } = await db.auth.getUser(); if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params; const { data: job } = await db.from("jobs").select("id,client_id,poster_id,organization_id,listing_type").eq("id", id).maybeSingle(); if (!job || !(await canManageJob(user.id, job))) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const body = await request.json().catch(() => ({})); const update: Record<string, unknown> = {}
  for (const key of editable) if (body[key] !== undefined) update[key] = body[key]
  if (body.listing_type !== undefined) {
    if (body.listing_type !== job.listing_type) return NextResponse.json({ error: "Opportunity type cannot be changed after posting." }, { status: 400 })
    const terms = opportunityFields(body)
    if (!terms) return NextResponse.json({ error: "Choose valid internship stipend and duration details." }, { status: 400 })
    Object.assign(update, terms)
  }
  if (job.listing_type === "internship") {
    Object.assign(update, { job_type: "internship", salary_min: null, salary_max: null })
  } else if (body.job_type === "internship") {
    return NextResponse.json({ error: "Post a new internship for this opportunity type." }, { status: 400 })
  }
  if (body.work_mode !== undefined) {
    const geography = listingLocation(body)
    const area = typeof body.target_area === "string" ? body.target_area.trim() : ""
    if (!geography || area.length > 100) return NextResponse.json({ error: "Select a valid state and district for local listings." }, { status: 400 })
    Object.assign(update, geography, {
      target_area: geography.work_mode === "local" ? area || null : null,
      location: geography.target_district ? geography.target_district + ", " + geography.target_state : update.location,
    })
  }
  if (body.hiring_commission !== undefined) {
    const fee = body.hiring_commission
    if (typeof fee !== "number" || !Number.isFinite(fee) || (fee !== 0 && fee < 1) || fee > 10_000_000) {
      return NextResponse.json({ error: "Enter zero or at least ₹1 for a hiring fee." }, { status: 400 })
    }
    update.hiring_commission = fee
  }
  const { error } = await db.from("jobs").update(update).eq("id", id); if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const db = await createClient(); const { data: { user } } = await db.auth.getUser(); if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await params; const { data: job } = await db.from("jobs").select("id,client_id,poster_id,organization_id").eq("id", id).maybeSingle(); if (!job || !(await canManageJob(user.id, job))) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const { error } = await db.from("jobs").update({ status: "deleted" }).eq("id", id); if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
