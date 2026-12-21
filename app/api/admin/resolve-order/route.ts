import { adminViewer } from "@/lib/admin/access"
import { onboardingDb } from "@/lib/onboarding/server"
import { uuid } from "@/lib/marketplace/applications"
import { marketplaceGateway } from "@/lib/marketplace/payment"

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return new Response(null, { status: 403 })
  const admin = await adminViewer()
  if (!admin) return new Response(null, { status: 403 })
  const form = await request.formData().catch(() => null)
  const id = form?.get("id"), action = form?.get("action")
  if (!uuid(id) || (action !== "approve" && action !== "refund") || form?.get("confirm") !== "yes") {
    return Response.json({ error: "Confirm the order and action first." }, { status: 400 })
  }
  try {
    const gateway = action === "refund" ? marketplaceGateway(false) : null
    if (gateway && gateway.mode !== "live") return Response.json({ error: "Live refunds are unavailable." }, { status: 503 })
    const { data: order, error } = await onboardingDb().rpc("marketplace_admin_resolve_order", {
      p_order: id, p_admin: admin.id, p_action: action,
    })
    if (error) throw Error()
    if (!order?.id) return Response.json({ error: "This order cannot be resolved with that action." }, { status: 409 })
    if (!gateway) return Response.json({ message: "Delivery approved and funds released." })
    if (!/^pay_[A-Za-z0-9]+$/.test(order.razorpay_payment_id)) throw Error()
    const response = await fetch(`https://api.razorpay.com/v1/payments/${order.razorpay_payment_id}/refund`, {
      method: "POST",
      headers: {
        Authorization: "Basic " + Buffer.from(gateway.key + ":" + gateway.secret).toString("base64"),
        "Content-Type": "application/json",
        "X-Refund-Idempotency": id,
      },
      body: JSON.stringify({ amount: Number(order.total_paise) }),
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) throw Error()
    return Response.json({ message: "Refund requested. Funds remain held until Razorpay confirms." })
  } catch {
    return Response.json({ error: "Resolution could not be confirmed. Retry this same action to reconcile it." }, { status: 503 })
  }
}
