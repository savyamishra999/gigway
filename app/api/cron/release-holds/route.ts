import { timingSafeEqual } from "node:crypto"
import { onboardingDb } from "@/lib/onboarding/server"
import { reconcileDueLeadLinks } from "@/lib/marketplace/project-payments"
import { retryReviewedProofs } from "@/lib/utility/verification-proof"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) return Response.json({ error: "Cron authorization is unavailable." }, { status: 503 })
  const expected = Buffer.from("Bearer " + secret)
  const received = Buffer.from(request.headers.get("authorization") || "")
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return Response.json({ error: "Unauthorized." }, { status: 401 })
  }
  const db = onboardingDb()
  const [legacy, direct, unusedLeads, leadLinks, proofCleanup, returnedApplies] = await Promise.all([
    db.rpc("marketplace_release_hiring_holds"),
    db.rpc("marketplace_auto_approve_orders"),
    db.rpc("marketplace_release_unopened_leads"),
    reconcileDueLeadLinks().catch(() => ({ processed: 0, errors: 1 })),
    retryReviewedProofs(db).catch(() => [false]),
    db.rpc("marketplace_return_unused_applies"),
  ])
  return Response.json(
    { released: legacy.data ?? 0, autoApproved: direct.data ?? 0, unopenedLeadsReleased: unusedLeads.data ?? 0, leadLinks, returnedApplies: returnedApplies.data ?? 0 },
    { status: legacy.error || direct.error || unusedLeads.error || leadLinks.errors || proofCleanup.includes(false) || returnedApplies.error ? 503 : 200, headers: { "Cache-Control": "no-store" } },
  )
}
