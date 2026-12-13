import "server-only"
import { createHash } from "node:crypto"
import Razorpay from "razorpay"
import { onboardingDb } from "@/lib/onboarding/server"

export const tokenHash = (value: string) => createHash("sha256").update(value).digest("hex")
export const cookieName = (id: string) => "gw-order-" + id

export function marketplaceGateway() {
  const mode = process.env.MARKETPLACE_PAYMENTS_MODE
  const key = process.env.RAZORPAY_KEY_ID, secret = process.env.RAZORPAY_KEY_SECRET
  if ((mode !== "test" && mode !== "live") || !key?.startsWith("rzp_" + mode + "_") ||
      !secret || !process.env.MARKETPLACE_RAZORPAY_WEBHOOK_SECRET) throw new Error("Marketplace checkout is unavailable.")
  return { mode, key, secret, sdk: new Razorpay({ key_id: key, key_secret: secret }) }
}

export async function settleMarketplace(order: { id: string; mode: string; razorpay_order_id: string; total_paise: number }, paymentId: string) {
  const gateway = marketplaceGateway()
  if (!/^pay_[A-Za-z0-9]+$/.test(paymentId) || gateway.mode !== order.mode) throw new Error("Payment mismatch.")
  const payment = await gateway.sdk.payments.fetch(paymentId)
  if (payment.id !== paymentId || payment.order_id !== order.razorpay_order_id || Number(payment.amount) !== Number(order.total_paise) ||
      payment.currency !== "INR" || !["captured","refunded"].includes(payment.status)) throw new Error("Payment is pending or unavailable.")
  const db = onboardingDb()
  const { data, error } = await db.rpc("marketplace_capture_order", {
    p_id: order.id, p_order: order.razorpay_order_id, p_payment: payment.id,
    p_amount: order.total_paise, p_refunded: payment.status === "refunded" || Number(payment.amount_refunded) > 0,
  })
  if (error) throw new Error("Payment confirmation is pending.")
  return data
}

export async function settlePurchase(purchase: { id:string; mode:string; checkout_order:string; amount_paise:number }, paymentId:string) {
  const gateway=marketplaceGateway()
  if (gateway.mode!==purchase.mode || !/^pay_[A-Za-z0-9]+$/.test(paymentId)) throw new Error("Payment mismatch.")
  const payment=await gateway.sdk.payments.fetch(paymentId)
  if (payment.id!==paymentId || payment.order_id!==purchase.checkout_order || Number(payment.amount)!==Number(purchase.amount_paise) ||
      payment.currency!=="INR" || !["captured","refunded"].includes(payment.status)) throw new Error("Payment is pending.")
  const {data,error}=await onboardingDb().rpc("marketplace_set_purchase",{
    p_id:purchase.id,p_order:purchase.checkout_order,p_payment:payment.id,p_amount:purchase.amount_paise,
    p_refunded:payment.status==="refunded"||Number(payment.amount_refunded)>0,
  })
  if(error)throw new Error("Purchase confirmation is pending.")
  return data
}
