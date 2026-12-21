import "server-only"
import { onboardingDb } from "@/lib/onboarding/server"
import { marketplaceGateway, settlePurchase } from "./payment"

export const leadSelect = "id,target_id,owner_id,mode,status,amount_paise,checkout_order,provider_link_id,provider_link_url,provider_link_expires_at"
type Lead = {
  id: string; target_id: string; owner_id: string; mode: string; status: string; amount_paise: number
  checkout_order: string | null; provider_link_id: string | null; provider_link_url: string | null
  provider_link_expires_at: string | null
}
export const leadReference = (id: string) => "lead_" + id.replaceAll("-", "")

export async function reconcileLeadLink(purchase: Lead) {
  if (purchase.status !== "pending" || !purchase.provider_link_id) return purchase.status
  const gateway = marketplaceGateway(false)
  if (purchase.mode !== gateway.mode) throw new Error("Lead payment mode mismatch.")
  const link = await gateway.sdk.paymentLink.fetch(purchase.provider_link_id)
  if (link.id !== purchase.provider_link_id || link.reference_id !== leadReference(purchase.id) ||
      Number(link.amount) !== Number(purchase.amount_paise) || link.currency !== "INR") throw new Error("Lead checkout mismatch.")
  const paymentIds = Array.isArray(link.payments) ? link.payments.map(item => item?.payment_id) : []
  const db = onboardingDb()
  if (["expired", "cancelled"].includes(link.status) && Number(link.amount_paid) === 0 && !paymentIds.length) {
    const changed = await db.from("marketplace_purchases").update({ status: "expired" }).eq("id", purchase.id)
      .eq("status", "pending").eq("provider_link_id", link.id).is("checkout_order", null).select("status").maybeSingle()
    if (changed.error) throw new Error("Could not release the expired lead.")
    return changed.data?.status ?? "pending"
  }
  if (link.status !== "paid" || Number(link.amount_paid) !== Number(purchase.amount_paise) ||
      paymentIds.length !== 1 || !/^pay_[a-zA-Z0-9]+$/.test(String(paymentIds[0]))) return "pending"
  const payment = await gateway.sdk.payments.fetch(paymentIds[0])
  if (!payment.order_id || Number(payment.amount) !== Number(purchase.amount_paise) ||
      payment.currency !== "INR" || !["captured", "refunded"].includes(payment.status)) return "pending"
  if (purchase.checkout_order && purchase.checkout_order !== payment.order_id) throw new Error("Lead order mismatch.")
  if (!purchase.checkout_order) {
    const attached = await db.from("marketplace_purchases").update({ checkout_order: payment.order_id }).eq("id", purchase.id)
      .eq("status", "pending").eq("provider_link_id", link.id).is("checkout_order", null).select("id").maybeSingle()
    if (attached.error) throw new Error("Could not record the verified lead order.")
    if (!attached.data) {
      const current = await db.from("marketplace_purchases").select("checkout_order,status").eq("id", purchase.id).single()
      if (current.error || current.data.checkout_order !== payment.order_id) return "pending"
      if (current.data.status !== "pending") return current.data.status
    }
  }
  return await settlePurchase({ ...purchase, checkout_order: payment.order_id }, payment.id)
}

export async function reconcileDueLeadLinks() {
  const { data, error } = await onboardingDb().from("marketplace_purchases").select(leadSelect)
    .eq("product", "project_lead").eq("status", "pending").lte("provider_link_expires_at", new Date().toISOString())
    .order("provider_link_expires_at").limit(20)
  if (error) throw error
  const results = await Promise.allSettled(data.map(reconcileLeadLink))
  return { processed: results.filter(result => result.status === "fulfilled").length, errors: results.filter(result => result.status === "rejected").length }
}
