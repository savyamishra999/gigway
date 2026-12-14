import { applicationViewer, uuid } from "@/lib/marketplace/applications"
import { marketplaceGateway, marketplaceSmokeService, settlePurchase } from "@/lib/marketplace/payment"
import { validSignature } from "@/lib/utility/server"
import { consentedCandidate, verifiedConsultant } from "@/lib/marketplace/recruiter"
import { cardJson, requireSameOrigin } from "@/lib/gigcard/server"
import { indiaLocation } from "@/lib/marketplace/india-location"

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
    if (marketplaceSmokeService()) return Response.json({error:"Utility purchases are unavailable during the booking smoke test."},{status:403})
    if (body.operation!=="create" || typeof product!=="string" || !["boost","cv_blast","contact","unlimited"].includes(product)) return Response.json({error:"Invalid product."},{status:400})
    const target=product==="boost"||product==="contact" ? body.target : null
    if ((product==="boost"||product==="contact")&&!uuid(target)) return Response.json({error:"Choose a listing or candidate."},{status:400})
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
    const row=await db.from("marketplace_purchases").insert({owner_id:user.id,product,target_id:target,consent_at:consent,mode:gateway.mode})
      .select("id,amount_paise").single()
    if(row.error) throw new Error("Could not reserve purchase.")
    const order=await gateway.sdk.orders.create({amount:row.data.amount_paise,currency:"INR",receipt:"mp_"+row.data.id.replace(/-/g,"")})
    if(Number(order.amount)!==Number(row.data.amount_paise)||order.currency!=="INR")throw new Error("Order mismatch.")
    const saved=await db.from("marketplace_purchases").update({checkout_order:order.id}).eq("id",row.data.id).select("id").single()
    if(saved.error)throw new Error("Could not attach order.")
    return Response.json({id:row.data.id,order:order.id,amount:row.data.amount_paise,key:gateway.key,mode:gateway.mode})
  } catch {
    return Response.json({error:"Marketplace checkout is unavailable or confirmation is pending."},{status:503})
  }
}
