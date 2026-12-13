import { onboardingDb } from "@/lib/onboarding/server"

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return new Response(null, { status: 403 })
  const { slug } = await params
  if (!/^[a-f0-9]{24}$/.test(slug)) return new Response(null, { status: 404 })
  const { error } = await onboardingDb().rpc("marketplace_record_partner_click", { p_slug: slug })
  return new Response(null, { status: error ? 503 : 204 })
}
