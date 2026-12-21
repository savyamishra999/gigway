import Link from "next/link"
import { redirect } from "next/navigation"
import { getViewer } from "@/lib/auth/server"
import { onboardingDb } from "@/lib/onboarding/server"

export default async function CompanyVerification() {
  const user = await getViewer()
  if (!user) redirect("/login")
  const db = onboardingDb()
  const [profile, review] = await Promise.all([
    db.from("profiles").select("unlocked_roles,role_metadata").eq("id", user.id).single(),
    db.from("marketplace_company_verifications").select("status,proof_type").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ])
  if (!profile.data?.unlocked_roles?.includes("employer")) redirect("/dashboard")
  const company = profile.data.role_metadata?.employer?.entity === "Company"
  return <main className="mx-auto max-w-2xl space-y-4 p-4 pb-24">
    <Link href="/dashboard/employer" className="text-sm font-semibold text-indigo-700">← Employer dashboard</Link>
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900">
      <h1 className="text-xl font-bold">Company verification</h1>
      {review.error ? <p role="alert">Verification status is currently unavailable.</p>
        : review.data && <p>Status <strong className="capitalize">{review.data.status}</strong> · {review.data.proof_type}</p>}
      {!company && <Link href="/onboarding/setup/employer" className="text-indigo-700 underline">Complete your company profile</Link>}
      {company && !review.error && (!review.data || review.data.status === "rejected") &&
        <form action="/api/marketplace/company-proof" method="post" encType="multipart/form-data" className="space-y-4">
          <label className="block">Proof type
            <select name="type" required className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2">
              {["GST", "Udyam", "Visiting card", "Shop photo"].map(type => <option key={type}>{type}</option>)}
            </select>
          </label>
          <label className="block">Proof file (PDF, JPEG or PNG, up to 3 MB)
            <input type="file" name="proof" accept="application/pdf,image/jpeg,image/png" required className="mt-1 block w-full" />
          </label>
          <p className="text-sm text-slate-600">Only verification admins can download the document.</p>
          <button className="min-h-11 rounded-lg bg-indigo-700 px-4 font-semibold text-white">Submit proof</button>
        </form>}
    </section>
  </main>
}
