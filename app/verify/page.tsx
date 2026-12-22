import { completionForCurrent, loginForCurrent } from "@/lib/auth/server"
import { createClient } from "@/lib/supabase/server"
import { redirect }     from "next/navigation"
import VerifyClient, { type VerifyRole } from "./VerifyClient"
import { resolveRoles, type RoleProfile } from "@/lib/roles"
import Verification from "@/components/utility/Verification"
import { utilityMode } from "@/lib/utility/server"
import { readSetup, setupDestination } from "@/lib/onboarding/server"

// Reproduces the exact original priority order for already-configured profiles —
// company > job_seeker > individual > freelancer — including the one quirk that's
// specific to verify: "both" find_work_type maps to freelancer here, not job_seeker
// (unlike showFreelancer/showJobSeeker elsewhere). Preserved on purpose: this is a
// paid, real-KYC flow and must not change behavior for anyone already configured.
function toVerifyRole(profile: RoleProfile): VerifyRole {
  const rawRoles = (profile.user_roles as string[] | null) ?? []
  const isFindWork = rawRoles.includes("find_work")
  const { find_work_type: fwType, hire_talent_type: htType, account_type: accountType } = profile

  if (accountType === "company" || htType === "company") return "company"
  if (isFindWork && fwType === "job_seeker") return "job_seeker"
  if (!isFindWork && htType === "individual") return "individual"
  return "freelancer"
}

export default async function VerifyPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginForCurrent("/verify"))

  const { data: profile } = await supabase
    .from("own_profiles")
    .select("verification_status,verification_paid_at,account_type,full_name,hire_talent_type,find_work_type,user_roles")
    .eq("id", user.id)
    .single()

  if (!profile?.verification_paid_at) {
    const setup = await readSetup(user.id)
    const destination = setupDestination(setup)
    if (destination.startsWith("/onboarding")) redirect(destination)
    return <main className="min-h-screen bg-slate-50 px-4 py-8 pb-24 text-slate-900">
      <div className="mx-auto max-w-xl space-y-4">
        <h1 className="text-xl font-bold">Get a GigWay Blue Tick</h1>
        <Verification mode={utilityMode()} />
      </div>
    </main>
  }
  if (!resolveRoles(profile).isConfigured) redirect(await completionForCurrent())

  return (
    <div className="min-h-screen bg-[#0A0A0F] py-12 px-4">
      <VerifyClient
        status={profile?.verification_status ?? null}
        paidAt={profile?.verification_paid_at ?? null}
        verifyRole={toVerifyRole(profile ?? {})}
        userName={profile?.full_name ?? null}
      />
    </div>
  )
}
