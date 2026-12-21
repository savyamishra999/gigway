import { timingSafeEqual } from "node:crypto"
import { onboardingDb } from "@/lib/onboarding/server"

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
  const [legacy, direct, unusedLeads] = await Promise.all([
    db.rpc("marketplace_release_hiring_holds"),
    db.rpc("marketplace_auto_approve_orders"),
    db.rpc("marketplace_release_unopened_leads"),
  ])
  return Response.json(
    { released: legacy.data ?? 0, autoApproved: direct.data ?? 0, unopenedLeadsReleased: unusedLeads.data ?? 0 },
    { status: legacy.error || direct.error || unusedLeads.error ? 503 : 200, headers: { "Cache-Control": "no-store" } },
  )
}
