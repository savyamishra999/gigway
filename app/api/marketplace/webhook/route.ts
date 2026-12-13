import { onboardingDb } from "@/lib/onboarding/server"
import { validSignature } from "@/lib/utility/server"
import { marketplaceGateway, marketplaceWebhookSecret, settleMarketplace, settlePurchase } from "@/lib/marketplace/payment"

export async function POST(request: Request) {
  const secret = marketplaceWebhookSecret()
  if (!secret) return new Response(null, { status: 503 })
  if (Number(request.headers.get("content-length")) > 256_000) return new Response(null, { status: 413 })
  const raw = await request.text()
  if (raw.length > 256_000 || !validSignature(raw, request.headers.get("x-razorpay-signature"), secret)) return new Response(null, { status: 401 })
  try {
    const event = JSON.parse(raw)
    if (!["payment.captured","refund.processed"].includes(event.event)) return new Response(null, { status: 204 })
    const pid = event.payload?.payment?.entity?.id ?? event.payload?.refund?.entity?.payment_id
    if (typeof pid !== "string") return new Response(null, { status: 400 })
    const gateway = marketplaceGateway(false)
    const payment = await gateway.sdk.payments.fetch(pid)
    const { data, error } = await onboardingDb().from("orders").select("id,mode,razorpay_order_id,total_paise").eq("razorpay_order_id",payment.order_id).maybeSingle()
    if (error) throw new Error("Order lookup failed.")
    if (data) {
      if (data.mode === gateway.mode) await settleMarketplace(data,pid)
    }
    else {
      const purchase=await onboardingDb().from("marketplace_purchases").select("id,mode,checkout_order,amount_paise")
        .eq("checkout_order",payment.order_id).maybeSingle()
      if(purchase.error)throw new Error("Purchase lookup failed.")
      if(purchase.data?.mode===gateway.mode)await settlePurchase(purchase.data,pid)
    }
    return new Response(null,{status:204})
  } catch { return new Response(null,{status:503}) }
}
