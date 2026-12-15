import { getViewer, completionForCurrent, loginForCurrent } from "@/lib/auth/server"
import { createClient } from "@/lib/supabase/server"
import { redirect } from "next/navigation"
import EditProfileForm from "@/components/profile/EditProfileForm"
import WorkModesEditor from "@/components/identity/WorkModesEditor"
import { readSetup } from "@/lib/onboarding/server"
import CandidateProfileEditor from "@/components/marketplace/CandidateProfileEditor"

export default async function EditProfilePage({ searchParams }: { searchParams: Promise<{ section?: string }> }) {
  const supabase = await createClient()
  const user = await getViewer()

  if (!user) {
    redirect(await loginForCurrent("/profile/edit"))
  }
  const query = await searchParams
  const setup = await readSetup(user.id)
  const candidate = !setup?.is_banned && setup?.unlocked_roles.includes("job_seeker")
  if (candidate && query.section === "candidate") {
    return <div className="mx-auto max-w-3xl px-4 py-8"><CandidateProfileEditor id={user.id} /></div>
  }

  let { data: profile, error: profileError } = await supabase
    .from("own_profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle()

  // Missing-view compatibility only. Keep the verified owner and cookie client;
  // select the editor's fields explicitly, without balances or document-review data.
  if (profileError?.code === "PGRST205") {
    const legacy = await supabase.from("profiles")
      .select("id,profile_completed,username,full_name,bio,avatar_url,tagline,location,phone,phone_is_public,is_private,verification_status,is_verified,user_roles,find_work_type,hire_talent_type,account_type,job_function,skills,portfolio_links,hourly_rate,availability,experience_years,experience_description,linkedin_url,cv_url,expected_salary,preferred_job_type,company_name,company_size,company_website,industry,gst_number")
      .eq("id", user.id).maybeSingle()
    profile = legacy.data
    profileError = legacy.error
  }

  if (profileError) throw new Error("Your profile could not be checked. Please try again.")

  // If onboarding not done, send them there first
  const onboardingDone = profile?.profile_completed === true && !!profile?.username
  if (!onboardingDone) redirect(await completionForCurrent())

  const [{ data: intents }, { data: memberships }] = await Promise.all([
    supabase.from("profile_intents").select("intent_type").eq("profile_id", profile.id).eq("is_active", true),
    supabase.from("organization_members").select("member_role, organizations(name, username, logo_url)").eq("profile_id", profile.id).eq("status", "active"),
  ])
  const activeModes = (intents ?? []).map(intent => intent.intent_type)
  const organizations = (memberships ?? [])
    .map(m => {
      const org = Array.isArray(m.organizations) ? m.organizations[0] : m.organizations
      return org ? { name: org.name as string, username: org.username as string, logoUrl: org.logo_url as string | null, role: m.member_role as string } : null
    })
    .filter((o): o is { name: string; username: string; logoUrl: string | null; role: string } => !!o)

  return (
    <div className="min-h-screen bg-[#0A0A0F] py-10 pb-24">
      <div className="container mx-auto max-w-3xl px-4">
        <div className="mb-8"><p className="text-xs font-bold tracking-[.16em] text-[#A99FFF]">YOUR PROFILE</p><h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Edit profile</h1><p className="mt-2 text-sm text-[#98A1B3]">Make it easy for the right people and opportunities to find you.</p></div>
        <div className="mb-6 rounded-2xl bg-white/[.04] p-4 ring-1 ring-white/8"><WorkModesEditor initialModes={activeModes} /></div>
        {candidate && <div className="mb-6"><CandidateProfileEditor id={user.id} /></div>}
        <div className="rounded-3xl bg-[#15151d] p-4 sm:p-7 ring-1 ring-white/8"><EditProfileForm profile={profile} userId={user.id} activeModes={activeModes} organizations={organizations} initialSection={query.section} /></div>
      </div>
    </div>
  )
}
