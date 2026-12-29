import "server-only"
import { onboardingDb } from "@/lib/onboarding/server"
import type { Journey, Stage } from "@/lib/onboarding/activation"

export async function recordActivation(owner: string, journey: Journey, stage: Stage) {
  const { error } = await onboardingDb().from("marketplace_activation_events")
    .upsert({ owner_id: owner, journey, stage }, { onConflict: "owner_id,journey,stage", ignoreDuplicates: true })
  return !error
}
