import { hasMarketplaceBasics } from "@/lib/onboarding/server"
import { applicationViewer, uuid } from "@/lib/marketplace/applications"
import { marketplaceGateway, marketplaceSmokeService, settlePurchase } from "@/lib/marketplace/payment"
import { validSignature } from "@/lib/utility/server"
import { consentedCandidate, verifiedConsultant } from "@/lib/marketplace/recruiter"
import { cardJson, requireSameOrigin } from "@/lib/gigcard/server"
import { indiaLocation } from "@/lib/marketplace/india-location"
import { leadReference, leadSelect, reconcileLeadLink } from "@/lib/marketplace/project-payments"

export async function POST(request:Request) {
  try {
    requireSameOrigin(request)
    const viewer=await applicationViewer()
    if (!viewer) return Response.json({error:"Sign in to continue."},{status:401})
    const body=await cardJson(request,12000)
    const {db,user}=viewer
    const gateway=marketplaceGateway()
    if (body.operation==="verify") {
      if (!uuid(body.id)) return Response.json({error:"Invalid order."},{status:400})
      const {data:purchase}=await db.from("marketplace_purchases").select("id,checkout_order,amount_paise,mode").eq("id",body.id).eq("owner_id",user.id).maybeSingle()
      if (!purchase || purchase.checkout_order!==body.razorpay_order_id || typeof body.razorpay_payment_id!=="string" ||
        !validSignature(purchase.checkout_order+"|"+body.razorpay_payment_id,body.razorpay_signature,gateway.secret)) return Response.json({error:"Invalid payment."},{status:400})
      return Response.json({state:await settlePurchase(purchase,body.razorpay_payment_id)})
    }
    const product=body.product
    if (typeof product === "string" && product !== "extra_apply_5" && !product.startsWith("credits_") && !hasMarketplaceBasics(viewer.profile)) return Response.json({ error: "Complete Quick Setup before making a purchase." }, { status: 403 })
    if (product === "extra_apply_5" && gateway.mode !== "live") return Response.json({ error: "Extra Apply checkout is unavailable." }, { status: 503 })
    if (marketplaceSmokeService()) return Response.json({error:"Utility purchases are unavailable during the booking smoke test."},{status:403})
    if (body.operation!=="create" || typeof product!=="string" || !["boost","cv_blast","contact","unlimited","credits_10","credits_35","credits_100","featured_job","talent_boost","project_lead","extra_apply_5"].includes(product)) return Response.json({error:"Invalid product."},{status:400})
    const requiresTarget = ["boost", "contact", "featured_job", "project_lead"].includes(product)
    const target = requiresTarget ? body.target : null
    if (requiresTarget && !uuid(target)) return Response.json({error:"Choose a listing or candidate."},{status:400})
    const roles: string[] = viewer.profile.unlocked_roles
    if ((product.startsWith("credits_") || product === "featured_job") && !roles.includes("employer")) {
      const owner = await db.from("jobs").select("id").eq("client_id", user.id).eq("is_claimed", true).limit(1).maybeSingle()
      if (!owner.data) return Response.json({ error: "Post or claim an opening before purchasing this product." }, { status: 403 })
    }
    if (product === "talent_boost" && !roles.some(role => ["freelancer", "job_seeker", "intern"].includes(role))) {
      return Response.json({ error: "Set up a talent role before buying a boost." }, { status: 403 })
    }
    if (product === "featured_job") {
      const listing = await db.from("jobs").select("id").eq("id", target).in("status", ["active","draft"])
        .or("client_id.eq." + user.id + ",poster_id.eq." + user.id).maybeSingle()
      if (!listing.data) return Response.json({ error: "Select one of your job or internship listings." }, { status: 404 })
    }
    if (product === "project_lead" && !roles.includes("freelancer")) {
      return Response.json({ error: "Switch to Freelancer to unlock project leads." }, { status: 403 })
    }
    const existing = product === "project_lead" ? await db.from("marketplace_purchases")
      .select(leadSelect).eq("owner_id", user.id).eq("target_id", target)
      .eq("product", product).eq("mode", gateway.mode).in("status", ["paid", "pending"]).maybeSingle() : null
    if (existing?.error) throw new Error("Could not check the existing reservation.")
    if (existing?.data?.status === "paid") return Response.json({ error: "This lead was already unlocked. Refresh the project page." }, { status: 409 })
    let expired = false
    if (existing?.data?.provider_link_id) {
      const state = await reconcileLeadLink(existing.data)
      expired = state === "expired" || state === "refunded"
      if (state === "paid") return Response.json({ error: "This lead was already unlocked. Refresh the project page." }, { status: 409 })
      if (!expired) return Response.json({ url: existing.data.provider_link_url })
    }
    if (!expired && existing?.data?.checkout_order) {
      return Response.json({ id: existing.data.id, order: existing.data.checkout_order, amount: existing.data.amount_paise, key: gateway.key, mode: gateway.mode })
    }
    let consent:string|null=null
    if (product==="boost") {
      const result=await db.from("gigs").select("id").eq("id",target).eq("freelancer_id",user.id).eq("status","active").maybeSingle()
      if(!result.data) return Response.json({error:"Active service unavailable."},{status:404})
    }
    if (product==="unlimited"||product==="contact") {
      if (!await verifiedConsultant(user.id)) return Response.json({error:"A verified consultant account is required."},{status:403})
    }
    if (product==="contact") {
      const candidate=await consentedCandidate(String(target))
      if (!candidate || target===user.id) return Response.json({error:"Candidate unavailable."},{status:404})
      consent=candidate.recruiter_consent_at
    }
    if (product==="cv_blast") {
      const profile=await db.from("profiles").select("role_metadata,recruiter_consent_at").eq("id",user.id).single()
      if(body.consent!==true || !viewer.profile.unlocked_roles.includes("job_seeker") || !profile.data?.role_metadata?.job_seeker?.resumePath) {
        return Response.json({error:"A saved resume and explicit consent are required."},{status:400})
      }
      const seeker = profile.data.role_metadata.job_seeker
      const category = seeker.category
      const district = indiaLocation(seeker.state, seeker.district)
      if (!district) return Response.json({ error: "Your saved job seeker profile needs a valid state and district before checkout." }, { status: 409 })
      const recipients=await db.from("profiles").select("id").eq("receive_cv_blasts",true)
        .eq("is_banned",false).contains("unlocked_roles",["consultant"])
        .eq("home_state",district.state).eq("home_district",district.district).eq("role_metadata->consultant->>blast_category",category).limit(50)
      const eligible=await Promise.all((recipients.data??[]).map(recipient=>verifiedConsultant(recipient.id)))
      if (!eligible.some(Boolean)) return Response.json({error:"No opted-in verified recruiters match your district and category yet."},{status:409})
      if (gateway.mode==="live") {
        consent=profile.data.recruiter_consent_at || new Date().toISOString()
        const saved=await db.from("profiles").update({recruiter_consent_at:consent}).eq("id",user.id)
        if(saved.error) throw new Error("Could not record consent.")
      } else consent=new Date().toISOString()
    }
    const row=!expired && existing?.data ? { data: existing.data, error: null } : await db.from("marketplace_purchases").insert({owner_id:user.id,product,target_id:target,consent_at:consent,mode:gateway.mode})
      .select("id,amount_paise").single()
    if (row.error?.code === "22023") return Response.json({ error: row.error.message }, { status: 409 })
    if(row.error) throw new Error("Could not reserve purchase.")
    if (product === "project_lead") {
      const expires = Math.floor(Date.now() / 1000) + 3600
      const callback = new URL("/api/marketplace/project-payment-return", request.url)
      callback.searchParams.set("id", row.data.id)
      const link = await gateway.sdk.paymentLink.create({
        amount: row.data.amount_paise, currency: "INR", accept_partial: false,
        description: "GigWay project lead", customer: {}, notify: { sms: false, email: false },
        reminder_enable: false, reference_id: leadReference(row.data.id), expire_by: expires,
        callback_url: callback.toString(), callback_method: "get",
      })
      const destination = new URL(link.short_url)
      if (destination.protocol !== "https:" || !["rzp.io", "razorpay.com"].includes(destination.hostname) ||
          !/^plink_[a-zA-Z0-9]+$/.test(link.id) || Number(link.expire_by) !== expires ||
          Number(link.amount) !== Number(row.data.amount_paise) || link.currency !== "INR" || link.reference_id !== leadReference(row.data.id)) {
        throw new Error("Lead checkout mismatch.")
      }
      const stored = await db.from("marketplace_purchases").update({
        provider_link_id: link.id, provider_link_url: destination.toString(), provider_link_expires_at: new Date(expires * 1000).toISOString(),
      }).eq("id", row.data.id).eq("status", "pending").is("provider_link_id", null).is("checkout_order", null).select("id").single()
      if (stored.error) throw new Error("Could not attach the checkout link.")
      return Response.json({ url: destination.toString() })
    }
    const order=await gateway.sdk.orders.create({amount:row.data.amount_paise,currency:"INR",receipt:"mp_"+row.data.id.replace(/-/g,"")})
    if(Number(order.amount)!==Number(row.data.amount_paise)||order.currency!=="INR")throw new Error("Order mismatch.")
    const saved=await db.from("marketplace_purchases").update({checkout_order:order.id}).eq("id",row.data.id).eq("status","pending").is("checkout_order",null).select("id").single()
    if(saved.error)throw new Error("Could not attach order.")
    return Response.json({id:row.data.id,order:order.id,amount:row.data.amount_paise,key:gateway.key,mode:gateway.mode})
  } catch {
    return Response.json({error:"Marketplace checkout is unavailable or confirmation is pending."},{status:503})
  }
}
