import { freelancerDirectory } from "@/lib/marketplace/freelancer-talent"
import { randomBytes } from "node:crypto"
import { getViewer } from "@/lib/auth/server"
import { onboardingDb, readSetup } from "@/lib/onboarding/server"

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return Response.json({ error: "Invalid origin." }, { status: 403 })
  const user = await getViewer()
  if (!user) return Response.json({ error: "Sign in to continue." }, { status: 401 })
  const profile = await readSetup(user.id)
  if (!profile || profile.is_banned) return Response.json({ error: "Profile unavailable." }, { status: 403 })
  const body = await request.json().catch(() => null)
  if (body?.kind === "job") {
    if (!profile.unlocked_roles.some((role: string) => ["gig_partner","consultant"].includes(role))) return Response.json({error:"Set up your partner or consultant role first."},{status:403})
    if (typeof body.id !== "string" || !/^[a-f0-9-]{36}$/i.test(body.id)) return Response.json({error:"Invalid job."},{status:400})
    const db=onboardingDb()
    const {data:job}=await db.from("jobs").select("id,client_id,poster_id,hiring_commission").eq("id",body.id).eq("status","active").gt("hiring_commission",0).maybeSingle()
    if(!job||[job.client_id,job.poster_id].includes(user.id))return Response.json({error:"Job unavailable for referral."},{status:404})
    const {data:link,error}=await db.from("gig_partner_links").insert({
      partner_id:user.id,item_type:"job",item_id:job.id,base_price:job.hiring_commission,custom_margin:0,slug:randomBytes(12).toString("hex"),
    }).select("slug").single()
    if(error)return Response.json({error:"Could not create referral link."},{status:503})
    return Response.json({url:"/jobs/"+job.id+"?ref="+link.slug})
  }
  if (!profile.unlocked_roles.includes("gig_partner")) return Response.json({ error: "Set up your GigPartner role first." }, { status: 403 })
  const margin = body?.margin
  if (typeof body?.id !== "string" || !/^[a-f0-9-]{36}$/i.test(body.id) ||
      typeof margin !== "number" || !Number.isSafeInteger(margin) || margin < 0 || margin > 1000000) {
    return Response.json({ error: "Enter a valid margin in whole rupees." }, { status: 400 })
  }
  const db = onboardingDb()
  const { data: service, error } = await db.from("gigs").select("id,title,price,description,freelancer_id")
    .eq("id", body.id).eq("status", "active").maybeSingle()
  if (error || !service) return Response.json({ error: "Service unavailable." }, { status: 404 })
  if (body.talent !== undefined) {
    if (body.talent !== service.freelancer_id || body.talent === user.id) return Response.json({ error: "Invalid portfolio offer." }, { status: 400 })
    const { data: consent } = await freelancerDirectory().eq("id", service.freelancer_id).maybeSingle()
    if (!consent) return Response.json({ error: "This portfolio is no longer available." }, { status: 404 })
  }
  const { data: link, error: linkError } = await db.from("gig_partner_links").insert({
    partner_id: user.id, item_type: "service", item_id: service.id,
    base_price: service.price, custom_margin: margin, slug: randomBytes(12).toString("hex"),
  }).select("slug,final_price").single()
  if (linkError) return Response.json({ error: "Could not create a share link." }, { status: 503 })
  return Response.json({ url: (body.talent ? "/talent/freelancer/" + service.freelancer_id : "/checkout/partner/" + link.slug) + "?ref=" + link.slug, price: link.final_price })
}
