import { applicationViewer, uuid } from "@/lib/marketplace/applications"
import { marketplaceGateway, settleHiring, type HiringOrder } from "@/lib/marketplace/payment"
import { cardJson, requireSameOrigin } from "@/lib/gigcard/server"
import { validSignature } from "@/lib/utility/server"

export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    const viewer = await applicationViewer()
    if (!viewer) return Response.json({ error: "Sign in to continue." }, { status: 401 })
    const body = await cardJson(request, 12000)
    const { db, user } = viewer
    if (body.operation === "verify") {
      if (!uuid(body.id) || typeof body.razorpay_payment_id !== "string") return Response.json({ error: "Invalid payment reference." }, { status: 400 })
      const { data } = await db.from("marketplace_hiring_orders").select("id,provider_order,amount_paise,mode")
        .eq("id", body.id).eq("employer_id", user.id).maybeSingle()
      const gateway = marketplaceGateway(false)
      if (!data?.provider_order || data.provider_order !== body.razorpay_order_id ||
          !validSignature(data.provider_order + "|" + body.razorpay_payment_id, body.razorpay_signature, gateway.secret)) {
        return Response.json({ error: "Invalid payment signature." }, { status: 400 })
      }
      return Response.json({ state: await settleHiring(data, body.razorpay_payment_id) })
    }
    if (body.operation !== "create" || !uuid(body.application)) return Response.json({ error: "Invalid application." }, { status: 400 })
    const gateway = marketplaceGateway()
    const result = await db.rpc("marketplace_reserve_hiring", { p_owner:user.id, p_application:body.application, p_mode:gateway.mode })
    if (result.error) throw new Error("Could not reserve the payment.")
    const order = result.data as (HiringOrder & { fresh:boolean; status:string }) | null
    if (!order) return Response.json({ error: "This joined applicant has no eligible hiring referral fee." }, { status: 409 })
    if (order.status === "paid") return Response.json({ state:"paid" })
    if (order.status === "refunded") return Response.json({ error:"This order was refunded. Contact support before paying again." }, { status: 409 })
    const receipt = "mh_" + order.id.replace(/-/g,"")
    const provider = order.provider_order ? await gateway.sdk.orders.fetch(order.provider_order) : order.fresh ?
      await gateway.sdk.orders.create({ amount: order.amount_paise, currency:"INR", receipt }) :
      (await gateway.sdk.orders.all({ receipt, count:100 })).items.find(item=>item.receipt===receipt)
    if (!provider || provider.receipt !== receipt || Number(provider.amount) !== Number(order.amount_paise) || provider.currency !== "INR") {
      return Response.json({error:"Order confirmation is pending. Please do not pay again."},{status:409})
    }
    if (!order.provider_order) {
      const linked=await db.from("marketplace_hiring_orders").update({provider_order:provider.id}).eq("id",order.id).is("provider_order",null).select("id").maybeSingle()
      if (linked.error) throw new Error("Could not attach the payment order.")
      if (!linked.data) {
        const current=await db.from("marketplace_hiring_orders").select("provider_order").eq("id",order.id).single()
        if (current.data?.provider_order !== provider.id) throw new Error("Order mismatch.")
      }
    }
    if (provider.status === "paid") {
      const payments=await gateway.sdk.orders.fetchPayments(provider.id)
      const captured=payments.items.find(payment=>["captured","refunded"].includes(payment.status))
      if (!captured) return Response.json({error:"Payment confirmation pending. Do not pay again."},{status:409})
      return Response.json({state:await settleHiring({...order,provider_order:provider.id},captured.id)})
    }
    return Response.json({ id:order.id, order:provider.id, amount:order.amount_paise, key:gateway.key })
  } catch {
    return Response.json({ error:"Hiring checkout is unavailable or confirmation is pending." }, { status:503 })
  }
}
