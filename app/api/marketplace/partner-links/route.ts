import { randomBytes } from "node:crypto"
import { getViewer } from "@/lib/auth/server"
import { onboardingDb, readSetup } from "@/lib/onboarding/server"

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return Response.json({ error: "Invalid origin." }, { status: 403 })
  const user = await getViewer()
  if (!user) return Response.json({ error: "Sign in to continue." }, { status: 401 })
  const profile = await readSetup(user.id)
  if (profile?.is_banned || !profile?.unlocked_roles.includes("gig_partner")) return Response.json({ error: "Set up your GigPartner role first." }, { status: 403 })
  const body = await request.json().catch(() => null)
  const margin = body?.margin
  if (typeof body?.id !== "string" || !/^[a-f0-9-]{36}$/i.test(body.id) ||
      typeof margin !== "number" || !Number.isSafeInteger(margin) || margin < 0 || margin > 1000000) {
    return Response.json({ error: "Enter a valid margin in whole rupees." }, { status: 400 })
  }
  const db = onboardingDb()
  const { data: service, error } = await db.from("gigs").select("id,title,price,description,freelancer_id")
    .eq("id", body.id).eq("status", "active").maybeSingle()
  if (error || !service) return Response.json({ error: "Service unavailable." }, { status: 404 })
  const { data: link, error: linkError } = await db.from("gig_partner_links").insert({
    partner_id: user.id, item_type: "service", item_id: service.id,
    base_price: service.price, custom_margin: margin, slug: randomBytes(12).toString("hex"),
  }).select("slug,final_price").single()
  if (linkError) return Response.json({ error: "Could not create a share link." }, { status: 503 })
  return Response.json({ url: "/checkout/partner/" + link.slug, price: link.final_price })
}
