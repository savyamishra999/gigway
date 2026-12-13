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
  const { data, error } = await onboardingDb().rpc("marketplace_release_hiring_holds")
  return error ? Response.json({ error: "Hold release failed." }, { status: 503 }) :
    Response.json({ released: data }, { headers: { "Cache-Control": "no-store" } })
}
