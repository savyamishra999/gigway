import { completionForCurrent, loginForCurrent } from "@/lib/auth/server"
import { createClient } from "@/lib/supabase/server"
import { redirect } from "next/navigation"
import { readSetup } from "@/lib/onboarding/server"
import JobForm from "@/components/jobs/JobForm"

export default async function NewJobPage({ searchParams }: { searchParams: Promise<{ organization?: string; type?: string }> }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect(await loginForCurrent("/jobs/new"))

  const { data: profile } = await supabase
    .from("profiles")
    .select("profile_completed")
    .eq("id", user.id)
    .single()

  if (!profile?.profile_completed && !(await readSetup(user.id))?.unlocked_roles.some((role: string) => role === "employer" || role === "consultant")) redirect(await completionForCurrent())

  const { data: memberships } = await supabase.from("organization_members").select("organization_id, member_role, organizations(id,name,entity_type)").eq("profile_id", user.id).eq("status", "active").in("member_role", ["owner", "admin"])
  const organizations = (memberships || []).map((membership: any) => membership.organizations).filter(Boolean)
  const query = await searchParams
  const requested = query.organization
  const initialOrganizationId = organizations.some((organization: any) => organization.id === requested) ? requested : ""
  return (
    <div className="min-h-screen bg-[#0F172A] py-10">
      <div className="container mx-auto px-4 max-w-2xl">
        <JobForm userId={user.id} organizations={organizations} initialOrganizationId={initialOrganizationId} initialType={query.type === "internship" ? "internship" : "job"} />
      </div>
    </div>
  )
}
