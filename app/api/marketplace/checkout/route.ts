import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { randomBytes } from "node:crypto"
import { getViewer } from "@/lib/auth/server"
import { onboardingDb } from "@/lib/onboarding/server"
import { cardJson, requireSameOrigin } from "@/lib/gigcard/server"
import { validSignature } from "@/lib/utility/server"
import { cookieName, marketplaceGateway, marketplaceSmokeService, settleMarketplace, tokenHash } from "@/lib/marketplace/payment"
import { uuid } from "@/lib/marketplace/applications"

import { currentPartnerRef, eligibleTalentPartner, returningServiceOffer } from "@/lib/marketplace/returning-referral"
import { freelancerDirectory } from "@/lib/marketplace/freelancer-talent"

export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    const form = await cardJson(request, 16000)
    const db = onboardingDb()
    const user = await getViewer()
    const jar = await cookies()
    if (form.operation === "verify" || form.operation === "approve") {
      if (!uuid(form.id)) return NextResponse.json({ error: "Invalid order." }, { status: 400 })
      const { data: order } = await db.from("orders").select("id,guest_token_hash,buyer_user_id,mode,razorpay_order_id,total_paise").eq("id", form.id).maybeSingle()
      const token = jar.get(cookieName(form.id))?.value
      if (!order || (!(user && user.id === order.buyer_user_id) && (!token || tokenHash(token) !== order.guest_token_hash))) return NextResponse.json({ error: "Order unavailable." }, { status: 404 })
      if (form.operation === "approve") {
        const result = await db.rpc("marketplace_order_work", { p_owner: user?.id ?? null, p_id: order.id, p_guest_hash: token ? tokenHash(token) : null, p_action: "approved", p_delivery: null })
        return NextResponse.json({ success: result.data === true }, { status: result.data === true ? 200 : 409 })
      }
      const gateway = marketplaceGateway()
      if (form.razorpay_order_id !== order.razorpay_order_id || typeof form.razorpay_payment_id !== "string" ||
          !validSignature(order.razorpay_order_id + "|" + form.razorpay_payment_id, form.razorpay_signature, gateway.secret)) {
        return NextResponse.json({ error: "Invalid payment signature." }, { status: 400 })
      }
      const state = await settleMarketplace(order, form.razorpay_payment_id)
      return NextResponse.json({ state })
    }

    const gateway = marketplaceGateway()
    if (form.operation !== "create" || !uuid(form.service)) return NextResponse.json({ error: "Invalid service." }, { status: 400 })
    const smokeService = marketplaceSmokeService()
    if (smokeService && (form.service !== smokeService || form.slug)) return NextResponse.json({ error: "Checkout is limited to the smoke-test service." }, { status: 403 })
    const name = typeof form.name === "string" ? form.name.trim() : ""
    const phone = typeof form.phone === "string" ? form.phone.trim() : ""
    const email = typeof form.email === "string" ? form.email.trim() : ""
    if (!name || name.length > 100 || !/^[0-9]{10}$/.test(phone) || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Enter a name, 10-digit phone number and email." }, { status: 400 })
    }
    const { data: gig, error: listingError } = await db.from("gigs").select("id,price,freelancer_id").eq("id", form.service).eq("status",smokeService ? "smoke_test" : "active").maybeSingle()
    if (listingError) return NextResponse.json({ error: "Could not check the service. Try again." }, { status: 503 })
    if (!gig?.freelancer_id) return NextResponse.json({ error: "This service is unavailable." }, { status: 404 })
    const selfPurchase = user?.id === gig.freelancer_id
    if (selfPurchase && !smokeService) return NextResponse.json({ error: "You cannot book your own service." }, { status: 403 })
    // Only the explicitly allowlisted smoke service can use a guest buyer
    // in the seller's browser. The per-order cookie authorizes approval.
    const buyerUserId = selfPurchase ? null : user?.id ?? null
    let base = Math.round(Number(gig.price) * 100), margin = 0, partner: string | null = null
    if (smokeService && base !== 1000) return NextResponse.json({ error: "Test service must be priced at ₹10." }, { status: 409 })
    const serviceOffer = form.slug || (!smokeService && await returningServiceOffer(gig.id))
    if (serviceOffer) {
      if (typeof serviceOffer !== "string" || !/^[a-f0-9]{24}$/.test(serviceOffer)) return NextResponse.json({ error: "Invalid offer." }, { status: 400 })
      const { data: link } = await db.from("gig_partner_links").select("base_price,custom_margin,partner_id")
        .eq("slug",serviceOffer).eq("item_id",gig.id).eq("item_type","service").maybeSingle()
      if (!link) return NextResponse.json({ error: "Offer unavailable." }, { status: 404 })
      base = Math.round(Number(link.base_price) * 100)
      margin = Math.round(Number(link.custom_margin) * 100)
      partner = link.partner_id
    } else if (!smokeService) {
      const stored = await currentPartnerRef()
      if (stored?.path === "/talent/freelancer/" + gig.freelancer_id && stored.ref !== user?.id) {
        const candidate = await freelancerDirectory().eq("id", gig.freelancer_id).maybeSingle()
        if (candidate.data) partner = await eligibleTalentPartner(stored.ref, gig.freelancer_id)
      }
    }
    if (!Number.isSafeInteger(base + margin) || base <= 0 || margin < 0 || base + margin > 10_000_000) return NextResponse.json({ error: "Invalid quoted amount." }, { status: 400 })
    const token = randomBytes(32).toString("hex")
    const { data: local, error } = await db.from("orders").insert({
      buyer_name:name,buyer_phone:phone,buyer_email:email,buyer_user_id:buyerUserId,guest_token_hash:tokenHash(token),
      service_id:gig.id,freelancer_id:gig.freelancer_id,partner_id:partner,base_paise:base,margin_paise:margin,mode:gateway.mode,
    }).select("id,total_paise").single()
    if (error) throw new Error("Order could not be reserved.")
    const provider = await gateway.sdk.orders.create({ amount: local.total_paise, currency: "INR", receipt: "mw_" + local.id.replace(/-/g,"") })
    if (Number(provider.amount) !== Number(local.total_paise) || provider.currency !== "INR") throw new Error("Order amount mismatch.")
    const saved = await db.from("orders").update({ razorpay_order_id:provider.id }).eq("id",local.id).is("razorpay_order_id",null).select("id").single()
    if (saved.error) throw new Error("Order could not be linked.")
    const response = NextResponse.json({ id:local.id, order:provider.id, amount:local.total_paise, key:gateway.key, mode:gateway.mode })
    response.cookies.set(cookieName(local.id),token,{ httpOnly:true, secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/",maxAge:60*60*24*90 })
    return response
  } catch {
    return NextResponse.json({ error: "Checkout is unavailable or payment confirmation is pending." }, { status: 503 })
  }
}
