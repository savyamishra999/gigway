import { loginForCurrent } from "@/lib/auth/server"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import OrganizationForm from "@/components/organizations/OrganizationForm"
import { readSetup } from "@/lib/onboarding/server"
export default async function NewOrganizationPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(await loginForCurrent("/organizations/new"))
  const profile = await readSetup(user.id)
  const employer = profile?.role_metadata?.employer
  const initial = ["Company","Organization / Team"].includes(employer?.entity) ? {
    name: employer.business, entity_type: employer.entity === "Company" ? "company" : "organization",
    industry: employer.industry, company_size: employer.team_size, location: [employer.district, employer.state].filter(Boolean).join(", "),
  } : undefined
  return <main className="min-h-screen bg-brand-ivory px-4 py-10 pb-24"><section className="mx-auto min-w-0 max-w-3xl"><div className="mb-8"><h1 className="text-2xl font-bold text-brand-midnight">Create Company Page</h1><p className="mt-3 max-w-xl text-brand-slate">Create a public page for your business or team. You can manage it with the same GigWay account.</p></div><OrganizationForm initial={initial} /></section></main>
}
