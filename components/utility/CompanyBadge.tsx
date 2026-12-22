import { BadgeCheck } from "lucide-react"
import { utilityDb } from "@/lib/utility/server"

export default async function CompanyBadge({ organizationId }: { organizationId: string }) {
  const db = utilityDb()
  const { data: reviews } = await db.from("utility_verifications").select("owner_id,reviewed_at")
    .eq("organization_id", organizationId).eq("badge_kind", "company").eq("status", "approved")
  if (!reviews?.length) return null
  const { data: orders } = await db.from("utility_orders").select("owner_id,verification_reviewed_at")
    .in("owner_id", reviews.map(review => review.owner_id)).eq("product", "professional_verified")
    .eq("amount_paise", 49900).eq("mode", "live").eq("status", "paid").gt("expires_at", new Date().toISOString())
  return orders?.some(order => reviews.some(review => order.owner_id === review.owner_id &&
    order.verification_reviewed_at === review.reviewed_at))
    ? <BadgeCheck aria-label="GigWay Verified Company" className="h-5 w-5 shrink-0 text-blue-600" /> : null
}
