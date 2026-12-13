import { applicationViewer, uuid } from "@/lib/marketplace/applications"

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return Response.json({ error: "Invalid origin." }, { status: 403 })
  const viewer = await applicationViewer()
  if (!viewer) return Response.json({ error: "Sign in to manage service orders." }, { status: 401 })
  const body = await request.json().catch(() => null)
  const { db, user } = viewer
  if (body?.action === "request") {
    if (!uuid(body.service)) return Response.json({ error: "Invalid service." }, { status: 400 })
    const { data: gig } = await db.from("gigs").select("id,price,freelancer_id").eq("id", body.service).eq("status", "active").maybeSingle()
    if (!gig?.freelancer_id || gig.freelancer_id === user.id) return Response.json({ error: "Service unavailable." }, { status: 404 })
    let quote = gig.price
    let partnerLink: string | null = null
    if (body.slug) {
      if (typeof body.slug !== "string" || !/^[a-f0-9]{24}$/.test(body.slug)) return Response.json({ error: "Invalid offer." }, { status: 400 })
      const { data: offer } = await db.from("gig_partner_links").select("id,final_price")
        .eq("slug", body.slug).eq("item_type", "service").eq("item_id", gig.id).maybeSingle()
      if (!offer) return Response.json({ error: "Offer unavailable." }, { status: 404 })
      quote = offer.final_price
      partnerLink = offer.id
    }
    const { error } = await db.from("marketplace_service_orders").insert({
      service_id: gig.id, buyer_id: user.id, seller_id: gig.freelancer_id, partner_link_id: partnerLink, quoted_price: quote,
    })
    if (error) return Response.json({ error: error.code === "23505" ? "An open request already exists for this service." : "Could not save the request." }, { status: 409 })
    return Response.json({ success: true }, { status: 201 })
  }
  if (!uuid(body?.id) || !["active","declined","delivered","approved"].includes(body.action)) return Response.json({ error: "Invalid order action." }, { status: 400 })
  const deliverable = typeof body.deliverable === "string" ? body.deliverable.trim() : null
  if (body.action === "delivered" && (!deliverable || deliverable.length > 4000)) return Response.json({ error: "Enter a deliverable or delivery notes under 4,000 characters." }, { status: 400 })
  const result = await db.rpc("marketplace_order_transition", { p_owner: user.id, p_id: body.id, p_action: body.action, p_deliverable: deliverable })
  return result.data === true ? Response.json({ success: true }) : Response.json({ error: "This order action is no longer available." }, { status: 409 })
}
