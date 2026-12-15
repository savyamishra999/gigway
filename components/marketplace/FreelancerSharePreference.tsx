import { onboardingDb } from "@/lib/onboarding/server"
import WalletForm from "./WalletForm"

export default async function FreelancerSharePreference({ owner }: { owner: string }) {
  const { data } = await onboardingDb().from("profiles").select("allow_recruiter_unlock").eq("id", owner).maybeSingle()
  if (!data) return null
  return <section className="space-y-2">
    <h2 className="text-lg font-bold">GigPartner portfolio sharing</h2>
    <WalletForm endpoint="/api/marketplace/consent" label={data.allow_recruiter_unlock ? "Stop talent sharing" : "Allow sharing"}>
      <input type="hidden" name="operation" value={data.allow_recruiter_unlock ? "stop-sharing" : "share-freelancer"} />
      {data.allow_recruiter_unlock ? <p className="text-sm">GigPartners can share your masked portfolio. Stopping talent sharing also turns off recruiter CV access and candidate pitches.</p> :
        <label className="flex items-start gap-2 text-sm">
          <input className="mt-1" type="checkbox" name="consent" value="yes" required />
          <span>Allow GigPartners to share my masked portfolio and let buyers see my booking contact details after payment.</span>
        </label>}
    </WalletForm>
  </section>
}
