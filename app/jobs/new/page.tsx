import { loginForCurrent } from "@/lib/auth/server"
import { createClient } from "@/lib/supabase/server"
import { redirect } from "next/navigation"
import { readSetup } from "@/lib/onboarding/server"
import JobForm from "@/components/jobs/JobForm"

export default async function NewJobPage({ searchParams }: { searchParams: Promise<{ organization?: string; type?: string }> }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect(await loginForCurrent("/jobs/new"))

  const { data: memberships } = await supabase.from("organization_members").select("organization_id, member_role, organizations(id,name,entity_type)").eq("profile_id", user.id).eq("status", "active").in("member_role", ["owner", "admin"])
  const organizations = (memberships || []).map((membership: any) => membership.organizations).filter(Boolean)
  const query = await searchParams
  const requested = query.organization
  const initialOrganizationId = organizations.some((organization: any) => organization.id === requested) ? requested : ""
  const setup = await readSetup(user.id)
  return (
    <div className="min-h-screen bg-[#0F172A] py-10">
      <div className="container mx-auto px-4 max-w-2xl">
        <JobForm userId={user.id} hasMobile={/^[0-9]{10}$/.test(setup?.mobile_number ?? "")} hasDistrict={Boolean(setup?.home_state && setup?.home_district)} organizations={organizations} initialOrganizationId={initialOrganizationId} initialType={query.type === "internship" ? "internship" : "job"} />
      </div>
    </div>
  )
}
