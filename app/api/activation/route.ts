import { getViewer } from "@/lib/auth/server"
import { activationJourney, activationStage } from "@/lib/onboarding/activation"
import { recordActivation } from "@/lib/onboarding/activation-server"

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return new Response(null, { status: 403 })
  const body = await request.json().catch(() => null)
  if (!activationJourney(body?.journey) || !activationStage(body?.stage) || body.stage === "signed_in") return new Response(null, { status: 400 })
  const viewer = await getViewer().catch(() => null)
  if (!viewer) return new Response(null, { status: 401 })
  const saved = await recordActivation(viewer.id, body.journey, body.stage).catch(() => false)
  return new Response(null, { status: saved ? 204 : 503 })
}
