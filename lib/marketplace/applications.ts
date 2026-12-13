import "server-only"
import { getViewer } from "@/lib/auth/server"
import { onboardingDb, readSetup } from "@/lib/onboarding/server"

export const uuid = (id: unknown): id is string => typeof id === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)

export async function applicationViewer() {
  const user = await getViewer()
  if (!user) return null
  const profile = await readSetup(user.id)
  return profile?.is_banned === false ? { user, profile, db: onboardingDb() } : null
}
