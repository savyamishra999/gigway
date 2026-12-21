import "server-only"
import { createHash } from "node:crypto"
import Razorpay from "razorpay"
import { onboardingDb } from "@/lib/onboarding/server"

export const tokenHash = (value: string) => createHash("sha256").update(value).digest("hex")
export const guestChatTopic = (guestHash: string) => "order-chat-refresh-" + tokenHash("guest-chat:" + guestHash)
export const cookieName = (id: string) => "gw-order-" + id

export function marketplaceWebhookSecret() {
  return process.env.RAZORPAY_MARKETPLACE_WEBHOOK_SECRET || process.env.MARKETPLACE_RAZORPAY_WEBHOOK_SECRET
}

export function marketplaceSmokeService() {
  const id = process.env.MARKETPLACE_SMOKE_SERVICE_ID
  return id && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) ? id : null
}

export type HiringOrder = { id:string; mode:string; provider_order:string | null; amount_paise:number }

export async function settleHiring(order: HiringOrder, paymentId: string) {
  const gateway = marketplaceGateway(false)
  if (!order.provider_order || gateway.mode !== order.mode || !/^pay_[A-Za-z0-9]+$/.test(paymentId)) throw new Error("Payment mismatch.")
  const payment = await gateway.sdk.payments.fetch(paymentId)
  if (payment.id !== paymentId || payment.order_id !== order.provider_order ||
      Number(payment.amount) !== Number(order.amount_paise) || payment.currency !== "INR" ||
      !["captured","refunded"].includes(payment.status)) throw new Error("Hiring payment is pending.")
  const { data,error } = await onboardingDb().rpc("marketplace_settle_hiring",{
    p_id:order.id,p_order:order.provider_order,p_payment:payment.id,p_amount:order.amount_paise,
    p_refund:payment.status === "refunded" || Number(payment.amount_refunded)>0,
  })
  if(error)throw new Error("Hiring payment confirmation is pending.")
  return data
}

export function marketplaceGateway(acceptingNewOrders = true) {
  const key = process.env.RAZORPAY_KEY_ID, secret = process.env.RAZORPAY_KEY_SECRET
  const mode = key?.startsWith("rzp_live_") ? "live" : key?.startsWith("rzp_test_") ? "test" : null
  if (!mode || !key || !secret || !marketplaceWebhookSecret() ||
      (acceptingNewOrders && process.env.MARKETPLACE_PAYMENTS_MODE !== mode)) throw new Error("Marketplace checkout is unavailable.")
  return { mode, key, secret, sdk: new Razorpay({ key_id: key, key_secret: secret }) }
}

export async function settleMarketplace(order: { id: string; mode: string; razorpay_order_id: string; total_paise: number }, paymentId: string) {
  const gateway = marketplaceGateway(false)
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
  const gateway=marketplaceGateway(false)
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
