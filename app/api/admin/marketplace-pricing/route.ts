import { adminViewer } from "@/lib/admin/access"
import { onboardingDb } from "@/lib/onboarding/server"

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin || !await adminViewer()) {
    return new Response(null, { status: 403 })
  }
  const form = await request.formData().catch(() => null)
  const values = [
    ["commission_bps", 0, 5000],
    ["withdrawal_min_paise", 20000, 10000000],
    ["credits_10_paise", 100, 1000000],
    ["credits_35_paise", 100, 1000000],
    ["credits_100_paise", 100, 1000000],
  ] as const
  const updates: Record<string, number> = {}
  for (const [field, min, max] of values) {
    const value = form?.get(field)
    const scaled = typeof value === "string" && /^\d+(?:\.\d{1,2})?$/.test(value) ? Math.round(Number(value) * 100) : NaN
    if (!Number.isSafeInteger(scaled) || scaled < min || scaled > max) {
      return Response.json({ error: "Enter percentages and rupee amounts within the specified limits." }, { status: 400 })
    }
    updates[field] = scaled
  }
  const { error } = await onboardingDb().from("marketplace_pricing").update(updates).eq("singleton", true)
  return error ? Response.json({ error: "Could not save marketplace pricing." }, { status: 503 })
    : Response.json({ message: "Pricing saved for future transactions." })
}
