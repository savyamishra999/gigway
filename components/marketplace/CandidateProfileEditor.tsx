import { onboardingDb } from "@/lib/onboarding/server"
import CandidateTerms from "./CandidateTerms"
import WalletForm from "./WalletForm"

export default async function CandidateProfileEditor({ id }: { id: string }) {
  const { data, error } = await onboardingDb().from("profiles")
    .select("role_metadata,allow_recruiter_unlock,candidate_pitch_consent_at,candidate_pitch_voice").eq("id", id).single()
  const seeker = data?.role_metadata?.job_seeker
  return <section id="candidate-profile" className="space-y-3 rounded-xl border bg-white p-4 text-brand-midnight">
    <h2 className="text-lg font-bold">Job &amp; internship profile</h2>
    {error ? <p role="alert">Candidate preferences could not be loaded.</p> : <WalletForm endpoint="/api/marketplace/candidate-pitches" label="Save candidate profile">
      <input type="hidden" name="operation" value="save-profile" />
      <CandidateTerms qualification={seeker?.highest_qualification} type={seeker?.candidate_type} />
      <label className="flex items-start gap-2 text-sm">
        <input className="mt-1" name="recruiter" type="checkbox" value="yes" defaultChecked={data?.allow_recruiter_unlock} />
        Allow eligible verified recruiters to unlock my contact details and résumé.
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input className="mt-1" name="share" type="checkbox" value="yes" defaultChecked={Boolean(data?.candidate_pitch_consent_at)} />
        Let GigPartners share my masked profile with signed-in employers. If I accept an interview and join, the employer can unlock my contact details and r?sum? after paying the hiring fee.
      </label>
      {seeker?.audioPath && <label className="flex items-start gap-2 text-sm">
        <input className="mt-1" name="voice" type="checkbox" value="yes" defaultChecked={data?.candidate_pitch_voice} />
        Include my saved voice intro in masked pitches. Use an intro without your contact details.
      </label>}
    </WalletForm>}
  </section>
}
