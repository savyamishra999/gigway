import { candidateTypes, qualifications } from "@/lib/marketplace/candidate-terms"

export default function CandidateTerms({ qualification, type }: { qualification?: string; type?: string }) {
  const field = "mt-1 block w-full min-w-0 rounded-lg border border-brand-borderLight bg-white px-3 py-2 text-brand-midnight"
  return <div className="grid gap-3 sm:grid-cols-2">
    <label className="min-w-0 font-semibold">Highest Qualification
      <select name="highest_qualification" defaultValue={qualification ?? ""} required className={field}>
        <option value="">Select qualification</option>
        {qualifications.map(item => <option key={item}>{item}</option>)}
      </select>
    </label>
    <label className="min-w-0 font-semibold">Looking For
      <select name="candidate_type" defaultValue={type ?? ""} required className={field}>
        <option value="">Select opportunity type</option>
        {Object.entries(candidateTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
  </div>
}
