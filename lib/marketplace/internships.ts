export type ListingType = "job" | "internship"

export function opportunityFields(body: Record<string, unknown>) {
  const listing_type = body.listing_type ?? (body.job_type === "internship" ? "internship" : "job")
  if (listing_type === "job") {
    if (body.job_type === "internship") return null
    return { listing_type, stipend_type: null, stipend_amount: null, duration_months: null }
  }
  if (listing_type !== "internship") return null
  const stipend_type = body.stipend_type
  const duration_months = Number(body.duration_months)
  const amount = Number(body.stipend_amount)
  if (!Number.isInteger(duration_months) || duration_months < 1 || duration_months > 36) return null
  if (stipend_type === "unpaid_certificate") return { listing_type, stipend_type, stipend_amount: null, duration_months }
  if (stipend_type !== "paid" || !Number.isFinite(amount) || amount < 0.01 || amount > 10_000_000) return null
  return { listing_type, stipend_type, stipend_amount: amount, duration_months }
}

export function internshipTerms(item: { stipend_type?: string | null; stipend_amount?: number | string | null; duration_months?: number | null }) {
  const stipend = item.stipend_type === "paid" && item.stipend_amount != null
    ? "₹" + Number(item.stipend_amount).toLocaleString("en-IN") + "/month"
    : item.stipend_type === "unpaid_certificate" ? "Unpaid · Certificate" : null
  const duration = item.duration_months ? item.duration_months + (item.duration_months === 1 ? " month" : " months") : null
  return [stipend, duration].filter(Boolean).join(" · ")
}
