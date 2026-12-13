import { onboardingDb } from "@/lib/onboarding/server"
import { validSignature } from "@/lib/utility/server"
import { settleMarketplace, settlePurchase } from "@/lib/marketplace/payment"

export async function POST(request: Request) {
  const secret = process.env.MARKETPLACE_RAZORPAY_WEBHOOK_SECRET
  if (!secret) return new Response(null, { status: 503 })
  if (Number(request.headers.get("content-length")) > 256_000) return new Response(null, { status: 413 })
  const raw = await request.text()
  if (raw.length > 256_000 || !validSignature(raw, request.headers.get("x-razorpay-signature"), secret)) return new Response(null, { status: 401 })
  try {
    const event = JSON.parse(raw)
    if (!["payment.captured","refund.processed"].includes(event.event)) return new Response(null, { status: 204 })
    const pid = event.payload?.payment?.entity?.id ?? event.payload?.refund?.entity?.payment_id
    if (typeof pid !== "string") return new Response(null, { status: 400 })
    const { marketplaceGateway } = await import("@/lib/marketplace/payment")
    const payment = await marketplaceGateway().sdk.payments.fetch(pid)
    const { data, error } = await onboardingDb().from("orders").select("id,mode,razorpay_order_id,total_paise").eq("razorpay_order_id",payment.order_id).maybeSingle()
    if (error) throw new Error("Order lookup failed.")
    if (data) await settleMarketplace(data,pid)
    else {
      const purchase=await onboardingDb().from("marketplace_purchases").select("id,mode,checkout_order,amount_paise")
        .eq("checkout_order",payment.order_id).maybeSingle()
      if(purchase.error)throw new Error("Purchase lookup failed.")
      if(purchase.data)await settlePurchase(purchase.data,pid)
    }
    return new Response(null,{status:204})
  } catch { return new Response(null,{status:503}) }
}
