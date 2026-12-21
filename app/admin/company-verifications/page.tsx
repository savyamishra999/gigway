import { redirect } from "next/navigation"
import { adminViewer } from "@/lib/admin/access"
import { onboardingDb } from "@/lib/onboarding/server"

export default async function CompanyVerifications() {
  if (!await adminViewer()) redirect("/")
  const { data, error } = await onboardingDb().from("marketplace_company_verifications")
    .select("id,business_name,proof_type,created_at").eq("status", "pending").order("created_at").limit(50)
  return <main className="mx-auto max-w-4xl space-y-4 p-4 text-slate-900">
    <h1 className="text-xl font-bold">Company verification queue</h1>
    {error ? <p role="alert">Company proofs could not be loaded.</p> : !data?.length && <p>No proofs awaiting review.</p>}
    {data?.map(review => <article key={review.id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="font-bold">{review.business_name}</h2>
      <p>{review.proof_type}</p>
      <a className="text-indigo-700 underline" href={"/api/marketplace/company-proof?id=" + review.id}>Download proof</a>
      <form action="/api/marketplace/company-proof" method="post" className="flex flex-wrap gap-2">
        <input type="hidden" name="id" value={review.id} />
        <button name="operation" value="approve" className="min-h-11 rounded-lg bg-indigo-700 px-4 font-semibold text-white">Approve</button>
        <button name="operation" value="reject" className="min-h-11 rounded-lg border border-slate-300 px-4 font-semibold">Reject</button>
      </form>
    </article>)}
  </main>
}
