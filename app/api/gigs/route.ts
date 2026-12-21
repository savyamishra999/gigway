import { hasMarketplaceBasics, readSetup } from "@/lib/onboarding/server"
import { filterListings, listingLocation, parseListingFilter } from "@/lib/marketplace/filter"
import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"
import { getUsageLimit, limitResponse } from "@/lib/billing/limits"

export async function GET(request: Request) {
  const supabase = await createClient()

  const { searchParams } = new URL(request.url)
  const category = searchParams.get("category")
  const search = searchParams.get("search")
  const requestedLimit = Number(searchParams.get("limit"))
  const limit = Number.isInteger(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 12) : null

  let query = supabase
    .from("gigs")
    .select("*, profiles:freelancer_id(full_name, avg_rating, is_verified)")
    .eq("status", "active")
    .order("created_at", { ascending: false })

  if (category && category !== "all") query = query.ilike("category", category)
  if (searchParams.has("mode")) query = filterListings(query, parseListingFilter(Object.fromEntries(searchParams)))
  if (limit) query = query.limit(limit)

  const { data: gigs, error } = await query

  if (error) {
    console.error("Route error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  let results = gigs || []

  if (search) {
    const s = search.toLowerCase()
    results = results.filter(
      (g: { title?: string; tags?: string[] }) =>
        g.title?.toLowerCase().includes(s) ||
        g.tags?.some((t: string) => t.toLowerCase().includes(s))
    )
  }

  return NextResponse.json({ gigs: results })
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  if (!hasMarketplaceBasics(await readSetup(user.id))) return NextResponse.json({ error: "Complete Quick Setup before posting.", next: "/onboarding/profile" }, { status: 403 })
  const body = await request.json().catch(() => null)
  const geography = body && listingLocation(body)
  if (!geography) return NextResponse.json({ error: "Choose a work mode and select a state and district for local listings." }, { status: 400 })
  const { title, description, category, price, delivery_days, tags } = body

  if (!title || !price || !category) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
  }
  const usage = await getUsageLimit(supabase, user.id, "gigs")
  if (!usage.allowed) return NextResponse.json(limitResponse(usage), { status: 403 })

  const { data: gig, error } = await supabase
    .from("gigs")
    .insert({
      owner_id: user.id,
      freelancer_id: user.id,
      ...geography,
      title,
      description: description || null,
      category: category.toLowerCase(),
      price: parseFloat(price),
      delivery_days: parseInt(delivery_days) || 3,
      tags: tags || [],
      status: "active",
    })
    .select("id")
    .single()

  if (error) {
    console.error("Route error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ success: true, gig_id: gig.id }, { status: 201 })
}
